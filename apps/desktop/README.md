# Desktop

One Electron process in the menu bar. It runs the Recorder for its whole life and opens the dashboard window on demand ([ADR-0007](../../docs/adr/0007-separate-capture-intent-from-history-availability.md)). The target is macOS. The Windows build paths stay, but nobody has run them.

| Area | Owns |
| --- | --- |
| [`src/main`](src/main) | Main process: [entry](src/main/index.ts), [lifecycle](src/main/lifecycle.ts) and app menu, [tray](src/main/tray.ts), login item, [dashboard window](src/main/main-window.ts), IPC, paths. [composition.ts](src/main/composition.ts) connects them. |
| [`src/main/recorder`](src/main/recorder) | The Recorder: capture intent, power events, preferences, the Screenpipe adapter |
| [`src/main/work-suggestions`](src/main/work-suggestions) | Local Work Suggestions: generation, the suggestion timeline and its store, the Work Classifier adapter |
| [`src/main/daily-review`](src/main/daily-review) | When suggestions are made and reviewed: the background pass, the reminder, their settings |
| [`src/preload`](src/preload) | The dashboard's narrow bridge, in the renderer's isolated context |
| [`src/renderer`](src/renderer) | Adapts the bridge to app-ui's host contracts |
| [`src/ipc`](src/ipc) | Electron-free IPC contracts shared by all three |

Only code under `src/main` may use Electron's main-process APIs.

## Processes

| Process | Lifetime |
| --- | --- |
| Main | From launch to Quit Recount. Owns the Recorder, tray and windows. |
| Renderer | One per open dashboard window |
| Recording engine | Screenpipe child. Watches the main PID and exits if it stops. |
| Work Classifier | Swift child per Work Suggestions run |

Login launches (`wasOpenedAtLogin` on macOS) start without a window. Cmd+Q is Quit Dashboard and only closes the window. Quit Recount, a Dock or OS quit, and SIGTERM/SIGINT stop capture and Screenpipe, then exit. [index.ts](src/main/index.ts) enters Effect once. The root fiber owns the process and exits after scope cleanup. Electron callbacks run through scoped `FiberSet` runners. Data and the Electron profile are in the OS app-data `Recount` directory. `RECOUNT_DESKTOP_DATA_DIR` overrides it. The capture preference is `recorder-preferences.json` in that directory.

## Recorder

[The Recorder](src/main/recorder/README.md) runs capture for the full life of the main process. It keeps what the user wants (`captureEnabled`) apart from what the machine does (sleep, lock, engine state). It serializes all transitions, so disable, wake and recovery cannot conflict.

## Request path

```text
Shared UI → renderer/recorded-activity.ts → preload/main.ts
  → [IPC: ipc/contracts.ts] → main/register-ipc.ts → main/ipc-handlers.ts
  → recorder/recorder.ts → recorder/screenpipe/session.ts → Screenpipe HTTP
```

[ipc/contracts.ts](src/ipc/contracts.ts) declares the payload, success and error schemas of each channel once, with the app-ui host schemas. Requests are objects. Operations without input use `Schema.Void`. [register-ipc.ts](src/main/register-ipc.ts) validates the sender. [renderer-request-owner.ts](src/main/renderer-request-owner.ts) cancels reads and generation when the window or document goes away. Capture mutations finish even if the renderer disappears.

- Only failures that the interface explains are typed (Work Suggestion reasons such as `appleIntelligenceOff`). All other failures die, and the interface shows a generic retry.
- The returned status carries the actionable reason of a failed capture (`permissionRequired` or `unavailable`).
- Activity summaries expose only app and window metadata, frame counts and active time. Work Suggestion evidence, which includes captured text, stays in the main process.

The [dashboard window](src/main/main-window.ts) is sandboxed with context isolation and no Node integration, denies permission requests and pop-ups, and allows navigation only to the dev server or packaged origin. External links pass [window-security.ts](src/main/window-security.ts). This is a navigation policy, not a full Electron security review.

## Daily review (experimental, macOS)

The Mac changes recorded work into suggested Time Entries. The user reviews them in the calendar. The server gets nothing until the user accepts a suggestion as a Time Entry.

```text
Recorder evidence → preparation → Work Classifier → generation → suggestion timeline (suggestions.json)
       ↑ background pass every 15 min · reminder at the end of the day · Generate in the calendar
                                         → review in the calendar → Time Entries
```

Inference stays in the main process. app-ui owns only the browser-safe [host contract](../../packages/app-ui/src/host/work-suggestions.ts) and the review UI. It has no prompts, model configuration or process protocols. Evidence, including captured text, never leaves the main process. The app does not store it.

[Work Suggestions](src/main/work-suggestions/README.md) tells about generation, the suggestion timeline and the Work Classifier. In summary:

- A run cuts recorded focus into blocks.
- The on-device classifier names the Project and the Activity of each block.
- The run merges the blocks into suggestions on the timeline of the Workspace, in `daily-review/suggestions.json`.
- Runs are incremental. Decisions stay when the user regenerates a day.

### When runs occur

- **Background pass** ([background-pass.ts](src/main/daily-review/background-pass.ts)): every 15 minutes after launch.
  1. It removes expired suggestions.
  2. It finishes the latest earlier day that a pass did not finish, for example because the Mac was asleep.
  3. It brings today up to date.

  The pass runs for the Workspace that is open in the interface. It uses the catalog and the calendar time zone that the interface sent last (`setActiveWorkspace`). The pass runs only when these conditions are true:

  - The app can read history. Recording can be off.
  - The setting is on.
  - [The Mac allows it](src/main/daily-review/background-work-conditions.ts): the Mac is not hot, and Low Power Mode is off. The app reads Low Power Mode from `pmset`.

  If a run is already in progress, the pass stops. The next pass does the remaining work.

- **Reminder** ([review-reminder.ts](src/main/daily-review/review-reminder.ts)): off by default. When it is on, the default time is 17:30 on weekdays. It checks every minute. It skips a day when it is more than one hour late ([schedule](src/main/daily-review/reminder-schedule.ts)). When the reminder is due, it brings today up to date, also when background generation is off. It shows a notification only when pending suggestions exist. A click on the notification opens the window on that day (`dayToOpen`).
- **Generate / Regenerate day**: a button in the calendar header, for the day on the screen.

After a run, the main process sends `dayChanged`. Then an open window reads the day again. `daily-review/daily-review.json` holds the settings, the active Workspace and the last reminded day ([store](src/main/daily-review/daily-review-store.ts)). The settings are in Settings › Recorder, under Daily review.

### Review

The calendar shows pending suggestions next to the Time Entries of the day ([app-ui](../../packages/app-ui/src/features/time-tracking/work-suggestions)).

- **Accept all** is in the header. It accepts all pending suggestions whose Project and Activity still exist. It creates Time Entries only for the parts that no Time Entry covers. Then it records each decision. If a write fails, that suggestion stays pending. A second accept fills only the remaining parts.
- **A click on a suggestion** opens it as a draft in the editor. If exactly one part is not logged, the draft covers that part. Otherwise, it covers the full suggestion. Save creates that Time Entry and accepts the suggestion. The panel can dismiss the suggestion instead.
- If the user deleted the Project or archived the Activity after generation, the suggestion shows it as unknown. Save then asks for a different one.

## Development and builds

- `vp run dev:all` runs the local stack and desktop ([development](../../docs/guides/development.md#local-stack)). Desktop runs the renderer dev server and Electron, and restarts on main-process changes. Build the engine first with `native:build:screenpipe:dev` ([native build](scripts/screenpipe/README.md)).
- `vp run @recount/desktop#test` runs the tests. Real capture needs `RUN_SCREENPIPE_SMOKE=1`. [Test support](../../docs/guides/testing.md#desktop-a-harness-for-failure-conditions) describes the harness. Process tests run under the default time budget. If a test is flaky, record it and fix the harness. Do not raise timeouts or weaken cleanup assertions.
- `vp run @recount/desktop#package:macos` (Apple Silicon, macOS 26 SDK) builds the fork, FFmpeg, classifier and app, fixed to the production API and served at the production web origin so auth cookies stay same-site. It signs the app and its four helpers with Developer ID and the hardened runtime (entitlements: [JIT only](packaging/entitlements.plist)), notarizes with the `recount-notary` keychain profile (`RECOUNT_NOTARY_KEYCHAIN_PROFILE` overrides it), checks `codesign`, `stapler` and `spctl`, and writes `Recount-<version>-arm64.dmg` and `.zip` to `dist/package`. A missing certificate fails the build. `smoke:packaged` checks the app with capture disabled.

macOS Screen Recording consent is checked through Electron before Screenpipe starts. Only explicit Enable or Retry may prompt; background starts leave capture failed with the setting preserved. macOS ties the permission to the Developer ID team and bundle identifier (`app.recount.desktop`), so it survives updates; entries from earlier ad-hoc builds can be removed. Screenpipe's own permission probe gives false positives and is not used.

## Releases

`version` in this package.json is the release version. Bump it, set `releasedProtocolRevision` in [packages/protocol](../../packages/protocol/src/rpc/v1/compatibility.ts) to the current `protocolRevision` if this build ships a new one (the release refuses otherwise), then run `vp run release:desktop` from the root: it packages and deploys [stacks/desktop-releases.ts](../../stacks/desktop-releases.ts), which owns the R2 bucket on `releases.recount.dev` and uploads `mac/Recount-<version>-arm64.zip`, the DMG at `mac` (the public download link) and the `mac/releases.json` feed last. Unchanged artifacts are not re-uploaded.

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
