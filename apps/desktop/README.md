# Recount Desktop

macOS is the primary desktop target for now. Windows is a secondary target: its native build paths are retained, but the recording engine has not been built or run on Windows during this integration. The Windows ONNX Runtime installer and artifact staging were checked with local fixtures on macOS; those checks do not establish Windows platform support.

Read [ADR-0007](../../docs/adr/0007-separate-capture-intent-from-history-availability.md) for the accepted lifetime and local-ownership decision. This guide maps its current implementation and outstanding distribution work. Shared domain execution follows [the architecture guide](../../docs/architecture.md); the Recorder is separate from the deferred client command runtime.

Recount Desktop is one Electron process that lives in the menu bar. [src/main/index.ts](src/main/index.ts) sets the profile, takes the singleton lock, registers quit listeners, waits for readiness, and runs [desktopLifecycle](src/main/lifecycle.ts) with [DesktopLayer](src/main/composition.ts). The dashboard is a window the process opens on demand; closing it hides the Dock icon and leaves capture running.

| Area | Owns |
| --- | --- |
| [`src/main`](src/main/README.md) | Everything in the main process: entry, lifecycle, app menu, tray, login item, dashboard window, IPC registration, paths |
| [`src/main/recorder`](src/main/recorder/README.md) | The Recorder service: capture intent, power events, preferences, and the Screenpipe adapter |
| [`src/main/work-suggestions`](src/main/work-suggestions) | Local Work Suggestions generation and the Work Classifier adapter |
| [`src/preload`](src/preload) | Runs in the renderer's isolated context and exposes the dashboard's narrow bridge |
| [`src/renderer`](src/renderer) | Adapts that bridge to the shared UI's host contracts |
| [`src/ipc`](src/ipc) | Electron-free IPC contracts shared by main, preload, and renderer |

The top level says where code runs: anything under `src/main` may use Electron's main-process APIs.

[UI host contracts](../../packages/app-ui/src/host) stay browser-safe.

## Process model

| Process | Lifetime |
| --- | --- |
| **Main process** | From launch to Quit Recount; owns the Recorder, tray, and windows |
| **Renderer** | One per open dashboard window; runs the UI from `packages/app-ui`. Preload runs inside it in an isolated context |
| **Recording engine** | Screenpipe child of the main process; watches its parent PID and exits if the main process dies |
| **Work Classifier** | Swift child started per Work Suggestions run |

Opening Recount again, from Finder, the Dock, or a login item, reaches the running process through the singleton lock and focuses the dashboard. Login launches (`wasOpenedAtLogin` on macOS, `--opened-at-login` on Windows) start in the menu bar without a window. **Quit Dashboard** (Cmd+Q) closes the window. **Quit Recount** in the tray or app menu, a Dock or OS quit, and SIGTERM/SIGINT stop capture and Screenpipe, then exit.

Recorder names the capture service and its coordinating state. RecordingEngine names the port for capture and stored history; RecordingEngineSession owns one acquired engine lifetime, and CaptureSession owns active capture within it. Recorded Activity names the evidence and host capability; Work Suggestions names the evidence-to-proposal workflow. The Work Classifier is only the private model-dependent classification step. See [the architecture vocabulary](../../docs/architecture.md#host-capabilities).

Capture preferences use `recorder-preferences.json` in the data directory, which is also Electron's profile (`userData`). Recorded Activity settings live at `settings/recorder`.

## Recorder lifecycle

[DesktopLayer](src/main/composition.ts) supplies `Recorder` with its preference store and [RecordingEngine](src/main/recorder/recording-engine.ts), then installs power events, tray, and IPC before [desktopLifecycle](src/main/lifecycle.ts) executes `Recorder.run`. Tray and IPC call `Recorder`; preferences persist `captureEnabled` in `recorder-preferences.json`. `Recorder` owns pending acquisition, session exit observation, and query scopes alongside its capture state transitions. The [Screenpipe adapter](src/main/recorder/screenpipe/session.ts) implements the session source with one scoped child and its authenticated [client](src/main/recorder/screenpipe/client.ts).

Start with [recorder.ts](src/main/recorder/recorder.ts). Its state distinguishes what the user wants (`captureEnabled`) from what the machine is doing (power and recording engine state). State changes share one lock so disable, wake-up, and recovery cannot independently decide to restart capture. Consent/readiness and child termination happen outside that lock. A separate intent lock serializes setting changes across stop/save without blocking status or power events.

- **Startup:** restore the on/off setting, defaulting to disabled. Install controls and power listeners, sample lock state, then start acquisition through the root-owned `run` effect. Enabled capture starts without a UI session or backend request; status is available during consent/readiness waits.
- **Enable/Disable:** `setCaptureEnabled(boolean)` saves the on/off setting. Enable saves before starting when awake, unlocked, and open for work. Disable stops the session before saving, so a disk failure cannot leave capture running.
- **Wake:** clear the relevant sleep/lock flag and reconcile. Capture waits until both sleeping and locked flags are cleared.
- **Recording engine failure:** `recorder.ts` checks attempt identity under its state lock and reports acquisition failure or unexpected exit with local diagnostics. Only transient failures consume the bounded retry budget. Missing helpers, configuration errors, and denied consent require intervention/manual retry. Interruption never schedules recovery. Recording engine defects are observed by `Recorder.run` and terminate the recorder root after cleanup, rather than being treated as recoverable startup failures.
- **Shutdown:** reject mutations, cancel recovery, and stop the session. Electron quit events and process termination signals close the process scope, which runs the Recorder's shutdown.

Each pending attempt has a scope that owns the acquired child and its queries. Disable, suspend, and shutdown invalidate that attempt and wait for cleanup outside the state lock. Replacements await the same cleanup before acquiring another child; stale completions cannot publish readiness. Closing the session scope terminates the child and cancels outstanding queries. Query results are awaited outside the recorder lock so slow history requests cannot block pause or shutdown.

## Main process and request path

[DesktopLayer](src/main/composition.ts) wires the Recorder, window, tray, power events, Work Suggestions, and IPC. [Lifecycle](src/main/lifecycle.ts) owns the app menu, open/activate/second-instance, and running the Recorder; [register-ipc](src/main/register-ipc.ts) owns scoped handlers and sender validation. [Preload](src/preload/main.ts) exposes the narrow bridge; [renderer composition](src/renderer/main.tsx) supplies the host capability to shared UI.

The process enters Effect once in [src/main/index.ts](src/main/index.ts), which sets the profile and singleton synchronously and registers quit listeners before waiting for readiness. The same root fiber owns the process lifetime and exits only after scope cleanup. Electron callbacks use scoped `FiberSet` runners that capture the process context. [Renderer request ownership](src/main/renderer-request-owner.ts) cancels reads and generation on window destruction, renderer loss, or main-document replacement, waiting for old cleanup before dispatching replacement work. Same-document navigation retains its owner. Capture mutations stay process-owned at IPC and complete accepted intent changes even if the renderer disappears. Process cleanup still interrupts all in-flight IPC requests. Configuration, paths, filesystem operations, and child processes use Effect facilities; pure calculations stay ordinary JavaScript.

### Follow a recorded-activity request

```text
Shared UI
  → renderer/recorded-activity.ts
  → preload/main.ts
  │ Electron IPC: ipc/contracts.ts
  → main/register-ipc.ts
  → main/ipc-handlers.ts
  → recorder/recorder.ts → recorder/screenpipe/session.ts → Screenpipe
```

For example, `getCaptureStatus` calls `window.recount.recordedActivity.getCaptureStatus()` through the renderer adapter. Preload invokes the channel, the main process validates the sender, and the Recorder produces its status. `captureEnabled` is the saved on/off choice; `capture` describes local capture readiness, not proof that new observations are arriving; a failed capture names only a reason the user can act on (`permissionRequired` or `unavailable`). `retryCapture` retries eligible capture without changing that choice, including leaving disabled capture disabled. [The IPC handlers](src/main/ipc-handlers.ts) translate Recorder failures into the host contract's errors. The renderer never reaches the Recorder or Screenpipe directly.

The Recorded Activity summary interface exposes only product-shaped screen activity summaries: app/window metadata, frame counts, estimated active time, and the requested range. [The native Screenpipe adapter](src/main/recorder/screenpipe/activity-summary.ts) owns the pinned response decoder and explicit mapping; audio, captured text, memories, guidance, and provider status fields are excluded from summary responses. Unavailable history reports `recordingEngineUnavailable`, without exposing recording engine-specific failure names.

Work Suggestions return supporting evidence, including captured text, to the local renderer through Electron IPC. Recorded Activity and suggestion evidence stay on-device and are not sent to the backend or external services. Approving a suggestion sends only the edited Time Entry start/stop and Project/Activity fields to the authoritative server workflow.

[ipc/contracts.ts](src/ipc/contracts.ts) defines each operation's channel, payload, success, and expected-error schemas once, using browser-safe schemas from `@recount/app-ui/host`. Requests are objects (`{ query }` and `{ enabled: boolean }`); operations without input declare `payload: Schema.Void` and take no arguments. The IPC helper handles Electron's argument tuples internally, validates incoming data, and encodes replies for structured clone. Chronological evidence for Work Suggestions is a main-process Recorder call ([recording-engine.ts](src/main/recorder/recording-engine.ts) owns its types), never a renderer channel.

The [window owner](src/main/main-window.ts) enables sandboxing/context isolation, disables Node integration, and denies renderer permission requests and checks. Packaged builds ignore the dev-server setting. Main-frame navigation permits the configured development origin or the packaged renderer origin; other navigation is blocked, and pop-ups are denied. Validated HTTP(S)/mailto targets can open externally through [the URL validator](src/main/window-security.ts). This is a small navigation policy, not an all-network firewall or full Electron security audit; redirect/subframe, CSP, packaging, and broader IPC security remain separate review concerns. [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security).

Tests cover failure conditions only. A test of one file sits beside it; every other test lives under `tests/`, with values in `tests/fixtures` and the fake Electron, scripted Recorder and fake Screenpipe in `tests/harness`. Tests that spawn processes are named `*.process.test.ts` and run in their own Vitest project. The opt-in smoke test exercises the pinned Screenpipe executable. [Test support](../../docs/guides/testing.md) explains the harness; the root `AGENTS.md` has the placement rule.

### Verification limits

Prefer tests of observable behavior through real local implementations over repeated forwarding checks or mocks that define the lifetime guarantees being asserted. Type checking and builds verify declarations and bundle entry points; they are not runtime integration tests.

- **Electron process lifetime:** the packaged smoke test launches the real app, checks renderer/preload IPC, and verifies that the process keeps running after the dashboard window closes, with capture disabled. Its synthetic H.265 encode/probe/frame-extraction check verifies the bundled FFmpeg tools without screen capture. Enabled capture after closing the dashboard, Dock icon hiding, login launches, and reopening from Finder while the dashboard is closed still require verification with the built product.
- **Native classifier:** the adapter tests exercise framing, validation, and cleanup with supplied process streams, not Apple's model or real OS process termination. Building the Swift helper verifies compilation only; availability, inference quality, and actual cancellation/cleanup need on-device verification.
- **Pinned chronological evidence:** the [evidence test](src/main/recorder/screenpipe/recorded-activity-evidence.test.ts) covers pagination integrity with supplied pages. The opt-in Screenpipe smoke test checks aggregate capture/pause behavior, not chronological `/search` completeness, focus semantics, or pagination against a revision-verified recording engine. That remains a verification gap.
- **Process-test timing:** tests that spawn Bun processes run under the default time budget. A successful retry does not establish reliability. Record a flake rather than extending timeouts or weakening cleanup assertions.

## Development and builds

- `vp run @recount/desktop#dev` starts the renderer dev server and the Electron app, which restarts when main-process code changes.
- `vp run @recount/desktop#native:build:screenpipe:dev` stages the faster incremental development recording engine.
- `vp run @recount/desktop#native:build:screenpipe` builds the full release of the local fork in `apps/desktop/native/screenpipe/` with persistent Cargo artifacts; see the [build guide](scripts/screenpipe/README.md).
- `vp run @recount/desktop#native:build:classifier` builds the optional Apple Work Classifier at `resources/work-classifier/recount-work-classifier`. This is an explicit development prerequisite requiring Xcode with the macOS 26 SDK; ordinary desktop builds do not compile or provision it. Recount still works without it.
- `vp run @recount/desktop#build` builds the renderer in `dist/renderer` and the main process and preload in `dist/electron`.
- `vp run @recount/desktop#test` runs the desktop tests; actual capture requires explicit `RUN_SCREENPIPE_SMOKE=1` opt-in.

## Ownership

Recorded Activity and the capture-enabled setting belong to the local OS user on this device. All recorder data stays local, independently of Recount accounts and Workspaces. Sign-in, sign-out, account switching, expired sessions, and backend outages do not affect capture or local history access. The Recorder has no backend credential or auth synchronization bridge. Screenpipe requests still authenticate with a process-local token.

The Electron singleton lock is held until cleanup finishes. The capture-enabled setting is persisted independently of process state. Disable stops capture even if saving fails; shutdown rejects subsequent mutations. Recording engine failures receive at most three automatic attempts, spaced one, two, and three seconds apart, until an enable/disable request or explicit retry resets the budget. Suspend and lock stop capture without changing the saved on/off choice. Resume/unlock re-evaluate local eligibility.

### Capture preference versus retry

`setCaptureEnabled(true)` and `retryCapture` are not interchangeable:

| Situation | Enable capture | Retry capture |
| --- | --- | --- |
| Saved preference | Saves `true` before reconciliation; storage failure prevents enabling/startup | Leaves storage untouched |
| Stopped capture, enabled and eligible, history available | Attempts capture startup | Attempts capture startup |
| Failed capture, enabled and eligible, history available | Resets capture to stopped, then attempts startup | Resets capture to stopped, then attempts startup |
| Failed history service | Does not restart the recording engine | Requests a fresh recording engine attempt, even while capture is disabled |
| Capture disabled | Enables it, then attempts capture startup when eligible | Leaves capture disabled; may recover the history service |
| Already running and eligible | Leaves it running | Leaves it running |

Both reset the capture recovery counter, reject shutdown-time mutations, and respect sleep/lock restrictions. Capture reconciliation starts only stopped capture; it waits for the preceding capture lifetime to finish cleanup. Retry also resets the recording engine recovery budget when it requests recovery of a failed history service. Disable inhibits capture immediately, independently of pending preference writes; it waits for capture cleanup before returning. On storage failure the current process stays stopped but the saved preference may still be enabled.

A successful request does not prove startup succeeded: enable/retry initiates asynchronous acquisition and can return `capture: { phase: "starting" }`; status polling observes subsequent readiness or failure, possibly with automatic recovery scheduled for transient failures. UI callers must inspect returned status as well as request errors. Keep retry separate so recovery cannot accidentally enable capture or depend on preference storage. [Recorder implementation](src/main/recorder/recorder.ts), [capture controls](../../packages/app-ui/src/routes/_authenticated/_workspace/$workspaceSlug/settings/recorder/-components/capture-controls.tsx).

Recorded Activity is queried through the running Screenpipe HTTP API. The recording engine starts with capture stopped and serves history without capture permissions. Enabling capture acquires scoped vision and UI workers through authenticated control; disabling, sleep, and lock stop those workers while leaving the database and history server running. Failed capture also leaves history available. Query-service failures recover separately with a bounded budget, even while capture is disabled. Complete quit stops both lifetimes. Recount does not read the Screenpipe database directly.

Activity-summary queries require explicit start and end dates throughout the host contract and IPC. The UI requests the last 24 hours; the Screenpipe client forwards those bounds without defaults.

## Local Work Suggestions (experimental Mac MVP)

The calendar shows confirmed entries alongside a separate suggestion review column. Generation is explicit, scoped to the selected Workspace and calendar day/time zone, including already recorded periods. Suggestions and captured evidence remain in memory and are discarded on scope changes or leaving the calendar. Individual review seeds the existing editable Time Entry form. Approval sends only start/stop and Project/Activity fields to the authoritative server workflow; overlapping entries can be approved through the same create action and never replace existing records.

Ownership starts at [the suggestion host](src/main/work-suggestions/work-suggestion-host.ts). The main process owns chronological history access, deterministic candidate preparation, native classification, validation, progress, cancellation, and classifier cleanup. Interface owns browser-safe [capability schemas](../../packages/app-ui/src/host/work-suggestions.ts) and review UI/state only. Chronological observations come from a main-process Recorder call, not a renderer history API. The Recorder continues to own capture; generation never enables disabled capture.

The pinned `/search` adapter explicitly disables cloud/frame inclusion, fixes UTC bounds, reads every OCR page in batches of 10,000 without the server's response cache, and requires every page to agree on the total, line up by offset, and together cover exactly that many distinct frames. Pagination drift, duplicate/missing rows, invalid responses, or exceeding a provisional 250 MB serialized-evidence budget fail the run rather than producing partial evidence. Requests accept any finite, positive-length interval without range-length or record-count caps; the review UI defaults to a selected day. Bounds are exclusive at the upper edge. This is drift detection over offset pagination, not a transactional Screenpipe snapshot. Bulk evidence reads have no client deadline; capture controls and activity summaries retain their 45-second deadline. Complete reads are held in memory; the byte budget is checked after response parsing and does not cap peak RAM, which includes parsing and object overhead. Cancellation and Recorder/session shutdown still interrupt the read.

Preparation uses provisional two-minute capture-gap/sustained-switch thresholds, a one-minute minimum block, and a 30-minute classification-block cap. Only focused observations support candidates; competing focused contexts on distinct displays within a provisional one-second capture-skew window are left unassigned. Display identity remains in inspectable evidence. Intervals end at observations rather than extrapolating work across substantial gaps. Original evidence stays inspectable; inference uses explicit first/middle/last distinct samples and bounded OCR excerpts. Adjacent identical classifications merge across gaps of at most two minutes, including brief ambiguous observations when a Project or Activity is identified. Background observations do not interrupt merging. When both classifications are unknown, the boundary observations must match in app, window, and URL before merging. Different contexts and substantial capture gaps stay separate. After merging, suggestions shorter than ten minutes are omitted and their time remains unassigned.

[The Swift Work Classifier](native/work-classifier.swift) uses only Foundation Models' on-device `SystemLanguageModel.default`, no tools, hosted fallback, or independently packaged weights. [Its native adapter](src/main/work-suggestions/apple-work-classifier.ts) owns the process protocol and lifetime; [the generation workflow](src/main/work-suggestions/work-suggestion-generation.ts) receives an injected `classify` operation and owns validation and interval assembly. The main process starts one classifier on demand per run with bounded NDJSON messages over child-process pipes and a fresh model session per block. There is no separate availability probe; the classifier checks availability when handling a classification request and returns `unavailable` if the OS or model is unsupported or not ready. The SDK exposes no tokenizer/context-size API; conservative UTF-8 byte budgeting reserves schema/instruction/output headroom within the documented 4,096-token context. Catalogs use short request-local keys mapped back to original IDs, and representative evidence uses a named table to avoid repeated field labels. All catalog names and the selected excerpts remain present. Oversized requests fail; the classifier never retries with silently truncated input. The single-block safety deadline remains 60 seconds; there is no whole-run deadline.

The local macOS package includes the helper, but does not provision Apple Intelligence or establish model availability. On the development 16 GB Apple Silicon Mac, one local day containing 8,508 observations yielded 39 candidates and completed evidence verification/classification in approximately 62 seconds, using a small synthetic catalog. This is feasibility only: the running recording engine lacked a revision stamp, accuracy was not measured, and peak RAM/battery impact and broad device qualification remain unverified. Clef comparison, learning from corrections, persistence, bulk approval, and background generation remain deferred.

Data and the Electron profile live under the OS app-data directory in `Recount`. `RECOUNT_DESKTOP_DATA_DIR` isolates both for tests.

## macOS package and releases

On an Apple Silicon Mac with Cargo, the macOS 26 Swift SDK, a Developer ID Application certificate in the login keychain and a `recount-notary` notarytool profile (see [one-time setup](#one-time-apple-setup)), run `vp run @recount/desktop#package:macos`. It builds the local Screenpipe fork, stages verified FFmpeg/ffprobe, and builds the classifier and application, then uses Electron Builder to sign the app and all four helpers with the hardened runtime, notarize and staple it, and produce `dist/package/Recount-<version>-arm64.dmg` and `.zip`, plus the unpacked `dist/package/mac-arm64/Recount.app`. It fails rather than produce an unsigned or unnotarized build, and checks the result with `codesign`, `stapler validate` and `spctl`. Set `RECOUNT_NOTARY_KEYCHAIN_PROFILE` to use another notarytool profile. The minimum is macOS 26.

The version in this package's `package.json` is the release version: it names the artifacts, becomes the bundle version, and is recorded in the build manifest. [packaging/entitlements.plist](packaging/entitlements.plist) grants only `allow-jit`, which V8 needs under the hardened runtime; the helpers receive the same file. Run `vp run @recount/desktop#smoke:packaged` after changing entitlements or helpers, because the hardened runtime is what usually breaks them.

The package includes bundled JavaScript, renderer assets/fonts, Screenpipe, FFmpeg/ffprobe, the classifier, and native input hashes in `Contents/Resources/build-manifest.json`. Signing changes native bytes, so those input hashes are not final package hashes. The packaging command rejects non-arm64 helpers and non-system native library dependencies. Public backend configuration is fixed to the repository's production API; dotenv files and backend secrets are excluded. Packaged renderer assets are served locally at the existing production web origin through Electron's HTTPS protocol handler, preserving the backend's trusted-origin and same-site cookie contract. Other HTTPS requests use Electron's normal network handler.

Quit Dashboard leaves capture running in the menu bar. Use Quit Recount before replacing the application. Profiles and capture data use the normal locations described above; preserve existing data before testing with a fresh profile.

On macOS the recorder checks Screen Recording access through Electron before starting Screenpipe. Explicit Enable or Retry actions may request OS consent when access is missing. Background startup, wake, unlock, and automatic recovery only check access; missing permission leaves capture failed with its enabled setting preserved and no automatic permission retry. If access remains denied, allow the installed Recount application in System Settings, choose Quit Recount, and reopen it. macOS ties the permission to the Developer ID team and bundle identifier (`app.recount.desktop`), so it survives updates; earlier ad-hoc builds used another identifier and their entries can be removed. The pinned CLI's own permission probe can report a false positive on newer macOS versions and is not used as proof of consent.

### Releasing

`vp run release:desktop` from the repository root packages the app, then deploys [stacks/desktop-releases.ts](../../stacks/desktop-releases.ts) with the `prod` profile. That stack owns the R2 bucket behind `releases.recount.dev` and uploads, in order, `mac/Recount-<version>-arm64.zip`, the latest DMG at `mac` itself (the public download link, `releases.recount.dev/mac`) and `mac/releases.json` (the update feed). The upload reruns only when the version or artifact hashes change. To ship, bump `version` here and run the command.

In packaged macOS builds the main process points Electron's built-in `autoUpdater` (Squirrel.Mac) at the feed, checks at startup and every four hours until a release is downloaded, and downloads in the background. Checks stop once one is waiting, because checking again can leave Squirrel.Mac unable to relaunch after installing. Squirrel.Mac verifies that a download is signed by the same Developer ID before installing it. Once a release is downloaded, the tray offers **Restart to Install**: it quits Recount like **Quit Recount**, which stops capture and Screenpipe first, then Squirrel.Mac replaces the bundle and relaunches it. The relaunched app restores the saved capture setting. A downloaded update is also installed whenever Recount quits for another reason, without a relaunch.

### One-time Apple setup

1. Enroll in the Apple Developer Program as an individual at developer.apple.com/programs/enroll (paid yearly; approval can take a few days).
2. In Xcode, Settings → Accounts, add the Apple ID, select the team, Manage Certificates → + → **Developer ID Application**. `security find-identity -v -p codesigning` then lists `Developer ID Application: <name> (<team id>)`. Export the certificate with its private key from Keychain Access as a `.p12` and keep it in a password manager; every future release is signed with it.
3. In App Store Connect → Users and Access → Integrations → App Store Connect API, create a team key with the Developer role and download the `.p8` (it downloads once). Note the key ID and issuer ID.
4. Store it for notarytool: `xcrun notarytool store-credentials recount-notary --key <path to .p8> --key-id <key id> --issuer <issuer id>`. Then delete the downloaded `.p8` or move it to a password manager.
5. Run `vp run @recount/desktop#package:macos` once and confirm `spctl -a -vv dist/package/mac-arm64/Recount.app` reports `Notarized Developer ID`.

## Distribution work still required

Login registration uses `--opened-at-login` on Windows; macOS ignores login-item arguments and reports `wasOpenedAtLogin`. The native recording engine lives at `screenpipe/<platform>/screenpipe[.exe]` under Electron's resources path.

The login toggle is enabled only in packaged macOS/Windows builds. Linux login registration, OS-disabled background execution, uninstall, Windows signing and updates, and crash-safe native process-tree supervision remain distribution requirements. Nothing restarts the main process after a crash; a crash-restart supervisor is deferred. The recording engine watches the main process PID from early initialization, requests shutdown on parent loss, and exits if cleanup stalls. This bounds recording engine lifetime after a crash or SIGKILL.

## Screenpipe authentication and security

The Recorder generates a random token each time it starts Screenpipe, passes it through `SCREENPIPE_API_KEY`, and sends it as `Authorization: Bearer <token>` on local HTTP requests. The token is not exposed to the app renderer and requires no Screenpipe account. Screenpipe binds to loopback by default.

This does not protect every endpoint or keep the token exclusively in memory:

- Screenpipe mirrors the supplied token into its SQLite secret store, normally in plaintext unless encryption is enabled.
- The fork still exempts `/health` and a few other routes from authentication. `/frames/*` and `/pipes/store/*` now require the token.
- CORS accepts any origin that starts with `http://localhost`, including hosts such as `localhost.example.com`.

Before distributing Recount, audit the remaining exemptions and the CORS policy, and verify access permissions on the recording directory.

These findings were checked against snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final approved MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Develop hardening independently in the local fork, following the [build guide](scripts/screenpipe/README.md). The [licensing constraint](../../AGENTS.md#screenpipe-licensing-constraint) governs imports of later official Screenpipe code.
