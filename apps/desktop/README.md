# Desktop

One Electron process in the menu bar that runs the Recorder for its whole life and opens the dashboard window on demand ([ADR-0007](../../docs/adr/0007-separate-capture-intent-from-history-availability.md)). macOS is the target; Windows build paths are kept but have never been run.

| Area | Owns |
| --- | --- |
| [`src/main`](src/main) | Main process: [entry](src/main/index.ts), [lifecycle](src/main/lifecycle.ts) and app menu, [tray](src/main/tray.ts), login item, [dashboard window](src/main/main-window.ts), IPC, paths; [composition.ts](src/main/composition.ts) wires it |
| [`src/main/recorder`](src/main/recorder) | The Recorder: capture intent, power events, preferences, the Screenpipe adapter |
| [`src/main/work-suggestions`](src/main/work-suggestions) | Local Work Suggestions and the Work Classifier adapter |
| [`src/preload`](src/preload) | The dashboard's narrow bridge, in the renderer's isolated context |
| [`src/renderer`](src/renderer) | Adapts the bridge to app-ui's host contracts |
| [`src/ipc`](src/ipc) | Electron-free IPC contracts shared by all three |

Only code under `src/main` may use Electron's main-process APIs.

## Processes

| Process | Lifetime |
| --- | --- |
| Main | Launch to Quit Recount; owns the Recorder, tray and windows |
| Renderer | One per open dashboard window |
| Recording engine | Screenpipe child; watches the main PID and exits if it dies |
| Work Classifier | Swift child per Work Suggestions run |

Login launches (`wasOpenedAtLogin` on macOS) start without a window. Cmd+Q is Quit Dashboard and only closes the window; Quit Recount, a Dock or OS quit, and SIGTERM/SIGINT stop capture and Screenpipe, then exit. [index.ts](src/main/index.ts) enters Effect once; the root fiber owns the process and exits after scope cleanup, and Electron callbacks run through scoped `FiberSet` runners. Data and the Electron profile live in the OS app-data `Recount` directory (`RECOUNT_DESKTOP_DATA_DIR` overrides it); the capture preference is `recorder-preferences.json` there.

## Recorder

Start at [recorder.ts](src/main/recorder/recorder.ts). It separates what the user wants (`captureEnabled`) from what the machine is doing (sleep, lock, engine state). One state lock serializes transitions so disable, wake and recovery cannot each decide to restart capture; consent, readiness waits, child termination and query results happen outside it, so slow history reads never block pause or shutdown. A separate intent lock serializes preference writes.

- **Enable** saves `true` before starting; **disable** stops capture before saving, so a disk failure cannot leave capture running.
- Each acquisition attempt has a scope owning its child and queries; stale attempts cannot publish readiness, and replacements wait for the old cleanup.
- Transient engine failures get three automatic retries (1, 2 and 3 seconds apart); missing helpers, configuration errors and denied consent need a manual retry. Engine defects end the Recorder root after cleanup.
- Sleep and lock stop capture; capture resumes only when both are cleared.

`setCaptureEnabled(true)` and `retryCapture` differ:

| Situation | Enable capture | Retry capture |
| --- | --- | --- |
| Saved preference | Saves `true` first; a storage failure prevents starting | Untouched |
| Capture disabled | Enables, then starts when eligible | Stays disabled; may recover the history service |
| History service failed | Does not restart the engine | Requests a fresh engine attempt, even while disabled |

Both reset the recovery budget and can return `capture: { phase: "starting" }`: success means startup began, so callers read the returned status. Retry never enables capture, and never depends on preference storage.

## Request path

```text
Shared UI → renderer/recorded-activity.ts → preload/main.ts
  → [IPC: ipc/contracts.ts] → main/register-ipc.ts → main/ipc-handlers.ts
  → recorder/recorder.ts → recorder/screenpipe/session.ts → Screenpipe HTTP
```

[ipc/contracts.ts](src/ipc/contracts.ts) declares each channel's payload, success and error schemas once, reusing app-ui host schemas; requests are objects, and no-input operations use `Schema.Void`. [register-ipc.ts](src/main/register-ipc.ts) validates the sender. [renderer-request-owner.ts](src/main/renderer-request-owner.ts) cancels reads and generation when the window or document goes away; capture mutations finish even if the renderer disappears. Errors stay coarse: capture mutations fail with the generic `RecordedActivityFailedError` (details go to the log), history reads add `recordingEngineUnavailable`, and a failed capture's actionable reason (`permissionRequired` or `unavailable`) travels in the returned status. Activity summaries expose only app/window metadata, frame counts and active time; Work Suggestion evidence, including captured text, goes only to the local renderer.

The [dashboard window](src/main/main-window.ts) is sandboxed with context isolation and no Node integration, denies permission requests and pop-ups, and allows navigation only to the dev server or packaged origin. External links pass [window-security.ts](src/main/window-security.ts). This is a navigation policy, not a full Electron security review.

## Work Suggestions (experimental, macOS)

Inference stays in the main process: app-ui owns only the browser-safe [host contract](../../packages/app-ui/src/host/work-suggestions.ts) and the review UI, never prompts, model configuration or process protocols. The classifier is replaceable at the workflow's injected `classify` operation.

Generation is explicit, for the selected Workspace and calendar day. [work-suggestion-host.ts](src/main/work-suggestions/work-suggestion-host.ts) reads chronological evidence from the Recorder (never a renderer channel), builds candidate intervals ([preparation limits](src/main/work-suggestions/work-suggestion-preparation.ts) are provisional), classifies them, and [validates and merges](src/main/work-suggestions/work-suggestion-generation.ts) the result. The evidence read pages OCR `/search` and fails rather than return partial evidence on pagination drift or past a 250 MB budget. It never enables capture.

[The Swift classifier](native/work-classifier.swift) uses only Apple's on-device `SystemLanguageModel.default`, one process per run and a fresh session per block, with UTF-8 byte budgets inside the 4,096-token context; oversized requests fail rather than truncate. It returns `unavailable` when the model is not ready. Build it with `native:build:classifier` (Xcode, macOS 26 SDK); the app works without it.

## Development and builds

- `vp run @recount/desktop#dev` runs the renderer dev server and Electron, restarting on main-process changes. Build the engine first with `native:build:screenpipe:dev` ([native build](scripts/screenpipe/README.md)).
- Set `VITE_BACKEND_URL` for local development ([development](../../docs/guides/development.md#local-stack)).
- `vp run @recount/desktop#test` runs the tests; real capture needs `RUN_SCREENPIPE_SMOKE=1`. [Test support](../../docs/guides/testing.md#desktop-a-harness-for-failure-conditions) describes the harness. Process tests run under the default time budget: record a flake and fix the harness rather than raising timeouts or weakening cleanup assertions.
- `vp run @recount/desktop#package:macos` (Apple Silicon, macOS 26 SDK) builds the fork, FFmpeg, classifier and app, fixed to the production API and served at the production web origin so auth cookies stay same-site. It signs the app and its four helpers with Developer ID and the hardened runtime (entitlements: [JIT only](packaging/entitlements.plist)), notarizes with the `recount-notary` keychain profile (`RECOUNT_NOTARY_KEYCHAIN_PROFILE` overrides it), checks `codesign`, `stapler` and `spctl`, and writes `Recount-<version>-arm64.dmg` and `.zip` to `dist/package`. A missing certificate fails the build. `smoke:packaged` checks the app with capture disabled.

macOS Screen Recording consent is checked through Electron before Screenpipe starts. Only explicit Enable or Retry may prompt; background starts leave capture failed with the setting preserved. macOS ties the permission to the Developer ID team and bundle identifier (`app.recount.desktop`), so it survives updates; entries from earlier ad-hoc builds can be removed. Screenpipe's own permission probe gives false positives and is not used.

## Releases

`version` in this package.json is the release version. Bump it, then run `vp run release:desktop` from the root: it packages and deploys [stacks/desktop-releases.ts](../../stacks/desktop-releases.ts), which owns the R2 bucket on `releases.recount.dev` and uploads `mac/Recount-<version>-arm64.zip`, the DMG at `mac` (the public download link) and the `mac/releases.json` feed last. Unchanged artifacts are not re-uploaded.

In packaged macOS builds the [updater](src/main/updater.ts) points Electron's `autoUpdater` (Squirrel.Mac) at the feed, checking at launch and every four hours until a release has downloaded; it then stops, because checking again can stop Squirrel.Mac from relaunching. Squirrel.Mac only installs updates signed by the same Developer ID. The tray then offers Restart to Install, which quits like Quit Recount (stopping capture and Screenpipe) and relaunches into the new version with the saved capture setting. A downloaded update also installs on any other quit, without relaunching.

One-time Apple setup:

1. Enroll in the Apple Developer Program as an individual at developer.apple.com/programs/enroll (paid yearly; approval can take a few days).
2. In Xcode, Settings → Accounts, add the Apple ID, select the team, Manage Certificates → + → **Developer ID Application**. `security find-identity -v -p codesigning` then lists `Developer ID Application: <name> (<team id>)`. Export the certificate with its private key from Keychain Access as a `.p12` and keep it in a password manager; every future release is signed with it.
3. In App Store Connect → Users and Access → Integrations → App Store Connect API, create a team key with the Developer role and download the `.p8` (it downloads once). Note the key ID and issuer ID.
4. `xcrun notarytool store-credentials recount-notary --key <path to .p8> --key-id <key id> --issuer <issuer id>`, then delete the `.p8` or move it to a password manager.
5. Run `vp run @recount/desktop#package:macos` once and confirm `spctl -a -vv dist/package/mac-arm64/Recount.app` reports `Notarized Developer ID`.

## Before distribution

- Uninstall, Windows signing and updates, Linux login items, respecting OS-disabled background execution, and a crash-restart supervisor.
- Electron security review: CSP, redirects and subframes, packaging, and IPC.
- Screenpipe hardening: each launch gets a random `SCREENPIPE_API_KEY` sent as a Bearer token and never exposed to the renderer, but Screenpipe stores it in plaintext SQLite, still exempts `/health` and some routes from auth, and its CORS accepts any origin starting with `http://localhost`. Audit those and the recording directory's permissions.
- Verify with the built product: capture after closing the dashboard, Dock icon hiding, login launches, classifier quality and resource use on target hardware.
