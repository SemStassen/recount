# Recount Desktop

Read [ADR-0007](../../docs/adr/0007-separate-capture-intent-from-history-availability.md) for the accepted lifetime and local-ownership decision. This guide maps its current implementation and outstanding distribution work. Shared domain execution follows [the architecture guide](../../docs/module-and-runtime-architecture.md); the desktop recorder is separate from the deferred client command runtime.

`apps/desktop` names the installed desktop product. One workspace package contains two independently running Electron runtimes:

- `src/main.ts` selects the runtime role: application by default, recorder with `--recorder` or a macOS login launch.
- The role launcher calls `startApplication()` from `src/application/start.ts` or `loadRecorder()` from `src/load-recorder.ts`. The recorder loader registers early process listeners, loads the separately built `dist/recorder/start.js`, and calls `startRecorder()` from `src/recorder/start.ts`. Importing the runtime entry point alone does not start it.
- `src/application` owns the interactive application runtime. Its `main/`, `preload/`, and `renderer/` directories make execution context explicit; `bridge/` holds the Electron-free IPC contracts and codecs.
- `src/recorder` owns capture, local recorded history, and the tray. Its files are organized by responsibility (see below).
- `src/shared` contains cross-runtime desktop infrastructure and contracts. Runtime-specific code stays in `application` or `recorder`; shared modules do not import either runtime. Shared desktop code may depend on Electron or Node and is distinct from the browser-safe UI interfaces.
- `src/shared/recorder-connection` owns the Effect RPC definitions, typed authenticated client, and filesystem discovery shared by the runtimes. RPC uses buffered JSON over loopback HTTP; Electron IPC remains the renderer bridge. Discovery is read on each call to reconnect after recorder restarts. The descriptor stays at version 1 during pre-release development; restart the recorder after contract changes.
- `packages/interface/src/platform/recorded-activity.ts` owns the browser-safe operations, results, and errors required by the UI, exported through `@recount/interface/platform`. Desktop supplies the implementation; its local protocol reuses these schemas directly.

The processes retain separate Electron profiles and singleton locks. Closing, quitting, or crashing the desktop app leaves Screen Capture running. The recorder tray offers **Quit Recount Completely**. Opening the desktop app from the tray starts another process from this same package.

## Process terminology

| Name | Meaning |
| --- | --- |
| **Application runtime** | Interactive application, including main process, preload, and renderer |
| **Application main process** | Creates windows and owns native integrations |
| **Renderer** | Runs the UI from `packages/interface` |
| **Preload** | Exposes the application bridge to the renderer; runs in the renderer process in an isolated context |
| **Recorder process** | Independently owns capture and history |

Use these names for runtime responsibilities. “Dashboard” refers to the product UI, including **Open Dashboard** and **Quit Dashboard** menu labels. Electron app/profile identities are **Recount Application** and **Recount Recorder**; the private singleton-message flag is `--quit-application`. The application main process and renderer are separate processes within the application runtime; preload is not a separate process.

Recorder names the background runtime; Recorded Activity names its evidence and the host capability; Work Suggestions names the evidence-to-proposal workflow. The Work Classifier is only the private model-dependent classification step. See [the architecture vocabulary](../../docs/module-and-runtime-architecture.md#host-capabilities).

The recorder-role flag is defined in `src/shared/process-arguments.ts`, and recorder login registration uses `--recorder`. The quit flag stays private to `src/shared/application-process.ts`, which owns both sending and detection. Capture preferences use `recorder-preferences.json`; discovery uses `recorder.json`. A configured data directory keeps separate `application-profile` and `recorder-profile` directories. No compatibility aliases, old-file fallback, or old settings URL redirect are provided. Stop any previously running desktop processes before using the new runtime identities, then configure capture preferences and Start at Login again. Existing files on disk are not deleted or migrated. Recorded Activity settings live at `settings/recorder`.

## Recorder structure

```text
src/recorder/
  start.ts            Wait for readiness, compose the recorder, and await shutdown
  composition.ts      Configuration and layer wiring
  recorder.ts         Capture enablement, power state, recovery decisions, and history access
  collector.ts        Private owner of the session, exit monitor, and query lifetime
  preference-store.ts Atomic capture-enabled setting persistence
  tray.ts             Status presentation, login toggle, and scoped tray controls
  power-events.ts     Suspend, lock, resume, and unlock handling
  rpc/
    server.ts         Authenticated loopback server and discovery file
    handlers.ts       Request dispatch and caller-facing error translation
  screenpipe/
    session.ts        Scoped acquisition of one ready Screenpipe process
    client.ts         Screenpipe health and activity queries
```

Tray controls and RPC handlers call `Recorder`; power events suspend capture and re-evaluate local eligibility before resuming. `RecorderPreferenceStore` restores `captureEnabled: boolean` from `recorder-preferences.json`. `composition.ts` configures and connects the runtime. The old enum-shaped setting is not migrated; update an existing development file to `{ "captureEnabled": true }` or `{ "captureEnabled": false }` before starting the recorder.

### Reading the recorder

Start with [recorder.ts](src/recorder/recorder.ts). Its state distinguishes what the user wants (`captureEnabled`) from what the machine is doing (power and collector state). Its workflows share one lock so disable, wake-up, and recovery cannot independently decide to restart capture.

- **Startup:** restore the on/off setting, defaulting to disabled. Enabled capture starts without a UI session or backend request.
- **Enable/Disable:** `setCaptureEnabled(boolean)` saves the on/off setting. Enable saves before starting when awake, unlocked, and open for work. Disable stops the session before saving, so a disk failure cannot leave capture running.
- **Wake:** clear the relevant sleep/lock flag and reconcile. Capture waits until both sleeping and locked flags are cleared.
- **Collector exit:** `collector.ts` checks session identity under the recorder's serialization and reports unexpected exit. The recorder owns the retry budget and rechecks eligibility before retrying through `reconcileCapture`.
- **Shutdown:** reject mutations, cancel recovery, and stop the session. The tray's **Quit Recount Completely** action shuts down capture locally and requests dashboard exit. Electron quit events and process termination signals close the recorder's resource scope; native clients do not have a shutdown RPC.

Each collector session has a scope that owns the child and its queries; closing it terminates the child and cancels outstanding queries. Query results are awaited outside the recorder lock so slow history requests cannot block pause or shutdown.

## Reading the application runtime

```text
src/application/
  start.ts                         Early application listeners and scoped lifecycle startup
  main/
    composition.ts                 Native window, recorder connection, and IPC wiring
    lifecycle.ts                   Ready, open, activate, and quit workflow
    main-window.ts                 Window creation, focus, navigation, and sender identity
    register-ipc.ts                Scoped registration and trusted-sender validation
    recorded-activity/handlers.ts  Recorder forwarding and transport-error translation
  preload/
    main.ts                        Expose the narrow window.recount bridge
    invoke-ipc.ts                  Typed Electron invocation
  renderer/
    main.tsx                       Compose the host capability and mount shared UI
    recorded-activity.ts            Implement the browser-safe UI capability
    window.d.ts                    Declare window.recount
  bridge/
    application-bridge.ts          IPC declarations and inferred preload bridge types
    ipc-contract.ts               Shared IPC validation and encoding implementation
```

Start with [main/lifecycle.ts](src/application/main/lifecycle.ts) for window lifetime, or [renderer/recorded-activity.ts](src/application/renderer/recorded-activity.ts) for a UI operation. [shared/bootstrap.ts](src/shared/bootstrap.ts) establishes the profile and singleton before readiness. Scope cleanup unregisters IPC handlers and destroys the window before process exit. `MainWindow.openOrFocus` creates one window or restores, shows, and focuses the existing window; callers do not check window existence.

[application/start.ts](src/application/start.ts) and [recorder/start.ts](src/recorder/start.ts) start their respective runtimes in the current process. Application startup is already bundled; [load-recorder.ts](src/load-recorder.ts) keeps recorder bundle loading and early process listeners beside the role launcher, outside the recorder implementation. `launchApplication()` spawns another process. [shared/application-process.ts](src/shared/application-process.ts) owns application launch and quit requests, including the private singleton-message flag. [shared/paths.ts](src/shared/paths.ts) owns data-directory configuration and separate Electron profile paths for both runtimes.

Each native process enters Effect once in [src/main.ts](src/main.ts). [shared/bootstrap.ts](src/shared/bootstrap.ts) establishes the profile and singleton synchronously, and startup registers early listeners before waiting for readiness or loading the recorder bundle. The same root fiber owns the process lifetime and exits only after scope cleanup. Electron callbacks use scoped `FiberSet` runners that capture the process context, and in-flight IPC requests are interrupted during scope cleanup. Configuration, paths, filesystem operations, and child processes use Effect facilities; pure calculations stay ordinary JavaScript. Dashboard launches deliberately unreference their detached children so recorder scope cleanup does not terminate the application.

### Follow a recorded-activity request

```text
Shared UI
  → application/renderer/recorded-activity.ts
  → application/preload/main.ts
  │ Electron IPC: application/bridge/application-bridge.ts
  → application/main/register-ipc.ts
  → application/main/recorded-activity/handlers.ts
  → shared/recorder-connection/client.ts
  │ Effect RPC over loopback HTTP: shared/recorder-connection/protocol.ts
  → recorder/rpc/handlers.ts
  → recorder/recorder.ts → recorder/collector.ts → Screenpipe
```

For example, `getCaptureStatus` calls `window.recount.recordedActivity.getCaptureStatus()` through the renderer adapter. Preload invokes the channel, the application main process validates the sender and forwards the request, and the recorder produces its status. `captureEnabled` is the saved on/off choice; `captureState` describes local capture readiness, not proof that new observations are arriving. `retryCapture` retries eligible capture without changing that choice, including leaving disabled capture disabled. The application main process owns discovery, authentication, and transport-error translation; the renderer does not connect directly to the recorder.

The Recorded Activity summary interface exposes only product-shaped screen activity summaries: app/window metadata, frame counts, estimated active time, and the requested range. [The native Screenpipe adapter](src/recorder/screenpipe/activity-summary.ts) owns the pinned response decoder and explicit mapping; audio, captured text, memories, guidance, and provider status fields are excluded from summary responses. Unavailable history reports `disabled` or `captureUnavailable`, without exposing collector-specific failure names.

Work Suggestions return supporting evidence, including captured text, to the local renderer through Electron IPC. Recorded Activity and suggestion evidence stay on-device and are not sent to the backend or external services. Approving a suggestion sends only the edited Time Entry start/stop and Project/Activity fields to the authoritative server workflow.

[shared/recorded-activity-contracts.ts](src/shared/recorded-activity-contracts.ts) defines each operation's payload, success, and expected-error schemas once, using browser-safe schemas from `@recount/interface/platform`, and owns the native-only evidence schemas. The IPC and RPC declarations bind them explicitly to their transports. Both use the same request objects (`{ query }` and `{ enabled: boolean }`); operations without input declare `payload: Schema.Void` and take no arguments. The IPC helper handles Electron's argument tuples internally and encodes replies for structured clone. Effect RPC supplies its own transport encoding and additionally exposes evidence reads only to native clients. Each transport validates incoming data; the contracts themselves do not execute requests.

In this codebase, `ipc` names Electron's renderer-to-main transport; `rpc` names Effect RPC over authenticated loopback HTTP to the independent recorder. RPC means invoking an operation across a communication seam, so the renderer's request/reply calls are also RPC in the general sense.

The [window owner](src/application/main/main-window.ts) enables sandboxing/context isolation, disables Node integration, and denies renderer permission requests and checks. Packaged builds ignore the dev-server setting. Main-frame navigation permits only the configured development origin; other navigation is blocked, and pop-ups are denied. Validated HTTP(S)/mailto targets can open externally through [the URL validator](src/application/main/window-security.ts). This is a small navigation policy, not an all-network firewall or full Electron security audit; redirect/subframe, CSP, packaging, and broader IPC security remain separate review concerns. [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security).

Focused behavior tests stay beside their source, including recorder and application main process lifecycle tests with substituted dependencies. Tests of collaboration between real implementations live under `tests/`; the opt-in smoke test exercises the pinned Screenpipe executable. See the test placement convention in the root `AGENTS.md`.

### Verification limits

Prefer tests of observable behavior through real local implementations over repeated forwarding checks or mocks that define the lifetime guarantees being asserted. Type checking and builds verify declarations and bundle entry points; they are not runtime integration tests.

- **Electron process lifetime:** there is no automated real-Electron application/recorder harness. The Bun recorder-host test exercises capture and RPC in another process, but does not prove that closing the actual application leaves capture running, that tray-launched applications survive recorder exit, or that packaged singleton quit messages reach the application. Verify those with the built Electron product; a synthetic spawner implementing its own unref/termination rules is not evidence for these guarantees.
- **Native classifier:** the adapter tests exercise framing, validation, and cleanup with supplied process streams, not Apple's model or real OS process termination. Building the Swift helper verifies compilation only; availability, inference quality, and actual cancellation/cleanup need on-device verification.
- **Pinned chronological evidence:** mocked HTTP tests cover pagination integrity and request bounds. The opt-in Screenpipe smoke test checks aggregate capture/pause behavior, not chronological `/search` completeness, focus semantics, or pagination against a revision-verified collector. That remains a verification gap.
- **Session-test timing:** the real Bun sidecar tests have intermittently exceeded their five-second test budgets on this development machine. A successful retry does not establish reliability. Record the flake rather than weakening cleanup assertions or silently extending timeouts.

## Development and builds

- `vp run @recount/desktop#dev` builds both runtimes, then starts the renderer dev server and the independent recorder.
- `vp run @recount/desktop#dev:application` starts only the renderer dev server.
- `vp run @recount/desktop#dev:recorder` builds and starts only the recorder.
- `vp run @recount/desktop#start:recorder` starts an already built recorder with `electron . --recorder`.
- `vp run @recount/desktop#build-screenpipe` builds the approved native snapshot separately.
- `vp run @recount/desktop#build-work-classifier` builds the optional Apple Work Classifier at `resources/work-classifier/recount-work-classifier`. This is an explicit development prerequisite requiring Xcode with the macOS 26 SDK; ordinary desktop builds do not compile or provision it. Recount still works without it. Rebuild it after the naming migration; the former Work Suggestions helper artifact is not used.
- `vp run @recount/desktop#build` builds the renderer in `dist/renderer`, application main process and preload in `dist/electron`, and recorder in `dist/recorder`. The individual build commands are `build:application` and `build:recorder`.
- `vp run @recount/desktop#test` runs both runtimes' tests; actual capture requires explicit `RUN_SCREENPIPE_SMOKE=1` opt-in.

## Ownership

Recorded Activity and the capture-enabled setting belong to the local OS user on this device. All recorder data stays local, independently of Recount accounts and Workspaces. Sign-in, sign-out, account switching, expired sessions, and backend outages do not affect capture or local history access. The recorder has no backend credential or auth synchronization bridge. Local RPC and Screenpipe requests still authenticate with process-local tokens.

The Electron singleton lock is held until cleanup finishes. The capture-enabled setting is persisted independently of process state. Disable stops capture even if saving fails; shutdown rejects subsequent mutations. Collector failures receive at most three automatic attempts, spaced one, two, and three seconds apart, until an enable/disable request or explicit retry resets the budget. Suspend and lock stop capture without changing the saved on/off choice. Resume/unlock re-evaluate local eligibility.

### Capture preference versus retry

`setCaptureEnabled(true)` and `retryCapture` are not interchangeable:

| Situation | Enable capture | Retry capture |
| --- | --- | --- |
| Saved preference | Saves `true` before reconciliation; storage failure prevents enabling/startup | Leaves storage untouched |
| Stopped, eligible collector | Attempts startup | Does not start it |
| Failed, enabled, eligible collector | Leaves it failed; a previously scheduled recovery may still run | Moves it to stopped, then attempts startup |
| Capture disabled | Enables it, then attempts startup if stopped | Leaves it disabled |
| Already running and eligible | Leaves it running | Leaves it running |

Both reset the recovery counter, reject shutdown-time mutations, and respect sleep/lock restrictions. Resetting the counter does not itself schedule recovery. Reconciliation starts only a stopped collector. Disable stops capture **before** saving; on storage failure the current process stays stopped but the saved preference may still be enabled.

A successful request does not prove startup succeeded: reconciliation catches startup failures and returns `captureState: "failed"`, possibly with automatic recovery scheduled. UI callers must inspect returned status as well as request errors. Keep retry separate so recovery cannot accidentally enable capture or depend on preference storage. [Recorder implementation](src/recorder/recorder.ts), [capture controls](../../packages/interface/src/routes/_app/_ready/$workspaceSlug/settings/recorder/-components/capture-controls.tsx).

Recorded Activity is queried through the running Screenpipe HTTP API. Disabling capture stops Screenpipe and temporarily makes history unavailable. Recount does not read the Screenpipe database directly. Keeping queries available while capture is disabled is deferred to a future change in the pinned Screenpipe fork.

Activity-summary queries require explicit start and end dates throughout the host contract, IPC, and recorder RPC. The UI requests the last 24 hours; the Screenpipe client forwards those bounds without defaults.

## Local Work Suggestions (experimental Mac MVP)

The calendar shows confirmed entries alongside a separate suggestion review column. Generation is explicit, scoped to the selected Workspace and calendar day/time zone, including already recorded periods. Suggestions and captured evidence remain in memory and are discarded on scope changes or leaving the calendar. Individual review seeds the existing editable Time Entry form. Approval sends only start/stop and Project/Activity fields to the authoritative server workflow; overlapping entries can be approved through the same create action and never replace existing records.

Ownership starts at [the application host](src/application/main/work-suggestions/host.ts). The application runtime owns chronological history access, deterministic candidate preparation, native classification, validation, progress, cancellation, and classifier cleanup. Interface owns browser-safe [capability schemas](../../packages/interface/src/platform/work-suggestions.ts) and review UI/state only. Chronological observations use a native-only recorder RPC operation, not a new renderer history API. The recorder continues to own capture independently; generation never enables disabled capture.

The pinned `/search` adapter explicitly disables cloud/frame inclusion, fixes UTC bounds, reads every OCR page in batches of 10,000, and verifies a second complete read agrees. Pagination drift, duplicate/missing rows, invalid responses, or exceeding a provisional 250 MB serialized-evidence budget per pass fail the run rather than producing partial evidence. Requests accept any finite, positive-length interval without range-length or record-count caps; the review UI defaults to a selected day. Bounds are exclusive at the upper edge. This is drift detection over offset pagination, not a transactional Screenpipe snapshot. Bulk evidence reads have no client deadline; capture controls and activity summaries retain their 45-second deadline. Complete reads are held in memory; the byte budget is checked after response parsing and does not cap peak RAM, which includes parsing, object overhead, and both verification passes. Cancellation and recorder/session shutdown still interrupt the read.

Preparation uses provisional two-minute capture-gap/sustained-switch thresholds, a one-minute minimum block, and a 30-minute classification-block cap. Only focused observations support candidates; competing focused contexts on distinct displays within a provisional one-second capture-skew window are left unassigned. Display identity remains in inspectable evidence. Intervals end at observations rather than extrapolating work across substantial gaps. Original evidence stays inspectable; inference uses explicit first/middle/last distinct samples and bounded OCR excerpts. Adjacent identical classifications merge across gaps of at most two minutes, including brief ambiguous observations when a Project or Activity is identified. Background observations do not interrupt merging. When both classifications are unknown, the boundary observations must match in app, window, and URL before merging. Different contexts and substantial capture gaps stay separate. After merging, suggestions shorter than ten minutes are omitted and their time remains unassigned.

[The Swift Work Classifier](native/work-classifier.swift) uses only Foundation Models' on-device `SystemLanguageModel.default`, no tools, hosted fallback, or independently packaged weights. [Its native adapter](src/application/main/work-suggestions/apple-work-classifier.ts) owns the process protocol and lifetime; [the generation workflow](src/application/main/work-suggestions/workflow.ts) receives an injected `classify` operation and owns validation and interval assembly. The application starts one classifier on demand per run with bounded NDJSON messages over child-process pipes and a fresh model session per block. There is no separate availability probe; the classifier checks availability when handling a classification request and returns `unavailable` if the OS or model is unsupported or not ready. The SDK exposes no tokenizer/context-size API; conservative UTF-8 byte budgeting reserves schema/instruction/output headroom within the documented 4,096-token context. Catalogs use short request-local keys mapped back to original IDs, and representative evidence uses a named table to avoid repeated field labels. All catalog names and the selected excerpts remain present. Oversized requests fail; the classifier never retries with silently truncated input. The single-block safety deadline remains 60 seconds; there is no whole-run deadline.

The helper is an explicit development build artifact, not a production-packaged/signed integration. On the development 16 GB Apple Silicon Mac, one local day containing 8,508 observations yielded 39 candidates and completed evidence verification/classification in approximately 62 seconds, using a small synthetic catalog. This is feasibility only: the running collector lacked a revision stamp, accuracy was not measured, and peak RAM/battery impact and broad device qualification remain unverified. Clef comparison, learning from corrections, persistence, bulk approval, and background generation remain deferred.

Data lives under Electron's app-data directory in `Recount` (macOS retains the existing Application Support location). `RECOUNT_DESKTOP_DATA_DIR` isolates data and the recorder Electron profile for tests. Windows/Linux installations using the earlier experimental paths must migrate their data explicitly. The recorder and application main process never share a Chromium profile.

## Distribution work still required

Package the renderer, launcher, and recorder as one versioned product. Both runtime roles use the same executable; login registration uses `--recorder`, and macOS login launches select recorder mode. A separate application main process executable configuration is unnecessary. The native collector belongs at `screenpipe/<platform>/screenpipe[.exe]` under Electron's resources path.

The login toggle is enabled only in packaged macOS/Windows builds. Linux login registration, signed helper identities, OS-disabled background execution, coordinated updates/uninstall, and crash-safe native process-tree supervision remain distribution requirements. Graceful scope cleanup does not cover SIGKILL.

## Screenpipe authentication and security

The recorder generates a random token each time it starts Screenpipe, passes it through `SCREENPIPE_API_KEY`, and sends it as `Authorization: Bearer <token>` on local HTTP requests. The token is not exposed to the app renderer and requires no Screenpipe account. Screenpipe binds to loopback by default.

This does not protect every endpoint or keep the token exclusively in memory:

- Screenpipe mirrors the supplied token into its SQLite secret store, normally in plaintext unless encryption is enabled.
- The pinned server exempts `/frames/*` from authentication, alongside `/health` and other routes. Frame handlers can return captured screenshots without a token.

Before distributing Recount, require authentication for sensitive frame endpoints in the pinned fork, audit the remaining exemptions, and verify access permissions on the recording directory.

These findings were checked against snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final approved MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Apply hardening to the pinned fork; do not upgrade beyond the approved revision without explicit human approval and a licensing review.
