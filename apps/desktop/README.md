# Recount Desktop

macOS is the primary desktop target for now. Windows is a secondary target: its native build paths are retained, but the collector has not been built or run on Windows during this integration. The Windows ONNX Runtime installer and artifact staging were checked with local fixtures on macOS; those checks do not establish Windows platform support.

Read [ADR-0007](../../docs/adr/0007-separate-capture-intent-from-history-availability.md) for the accepted lifetime and local-ownership decision. This guide maps its current implementation and outstanding distribution work. Shared domain execution follows [the architecture guide](../../docs/architecture.md); the desktop recorder is separate from the deferred client command runtime.

One package contains two independently running Electron runtimes. [src/main.ts](src/main.ts) selects application mode by default or recorder mode with `--recorder`/macOS login launch. [startApplication](src/application/start.ts) starts the interactive runtime; [loadRecorder](src/load-recorder.ts) registers early listeners, loads the recorder bundle, and calls [startRecorder](src/recorder/start.ts). Importing an entry point alone does not start it.

`src/application` owns the main process, preload, renderer, and Electron-free bridge contracts. `src/recorder` owns capture, history, and tray. `src/shared` owns cross-runtime desktop infrastructure and contracts and imports neither runtime. It may use Electron/Node; [UI host contracts](../../packages/app-ui/src/host) remains browser-safe.

The processes retain separate Electron profiles and singleton locks. Closing, quitting, or crashing the desktop app leaves Screen Capture running. The recorder tray offers **Quit Recount Completely**. Opening the desktop app from the tray starts another process from this same package.

## Process terminology

| Name | Meaning |
| --- | --- |
| **Application runtime** | Interactive application, including main process, preload, and renderer |
| **Application main process** | Creates windows and owns native integrations |
| **Renderer** | Runs the UI from `packages/app-ui` |
| **Preload** | Exposes the application bridge to the renderer; runs in the renderer process in an isolated context |
| **Recorder process** | Independently owns capture and history |

Use these names for runtime responsibilities. “Dashboard” refers to the product UI, including **Open Dashboard** and **Quit Dashboard** menu labels. Electron app/profile identities are **Recount Application** and **Recount Recorder**; the private singleton-message flag is `--quit-application`. The application main process and renderer are separate processes within the application runtime; preload is not a separate process.

Recorder names the background runtime; Recorded Activity names its evidence and the host capability; Work Suggestions names the evidence-to-proposal workflow. The Work Classifier is only the private model-dependent classification step. See [the architecture vocabulary](../../docs/architecture.md#host-capabilities).

The recorder-role flag is defined in `src/shared/process-arguments.ts`, and recorder login registration uses `--recorder`. The quit flag stays private to `src/shared/application-process.ts`, which owns both sending and detection. Capture preferences use `recorder-preferences.json`; discovery uses `recorder.json`. A configured data directory keeps separate `application-profile` and `recorder-profile` directories. Recorded Activity settings live at `settings/recorder`.

## Recorder lifecycle

[composition.ts](src/recorder/composition.ts) connects `Recorder`, its collector, preference store, power events, tray, and RPC server. Tray/RPC call `Recorder`; preferences persist `captureEnabled` in `recorder-preferences.json`. [Collector](src/recorder/collector.ts) owns the session, exit monitor, and query scope. [Screenpipe session](src/recorder/screenpipe/session.ts) acquires one ready child; [client](src/recorder/screenpipe/client.ts) owns health/history queries.

Start with [recorder.ts](src/recorder/recorder.ts). Its state distinguishes what the user wants (`captureEnabled`) from what the machine is doing (power and collector state). Its workflows share one lock so disable, wake-up, and recovery cannot independently decide to restart capture.

- **Startup:** restore the on/off setting, defaulting to disabled. Enabled capture starts without a UI session or backend request.
- **Enable/Disable:** `setCaptureEnabled(boolean)` saves the on/off setting. Enable saves before starting when awake, unlocked, and open for work. Disable stops the session before saving, so a disk failure cannot leave capture running.
- **Wake:** clear the relevant sleep/lock flag and reconcile. Capture waits until both sleeping and locked flags are cleared.
- **Collector exit:** `collector.ts` checks session identity under the recorder's serialization and reports unexpected exit. The recorder owns the retry budget and rechecks eligibility before retrying through `reconcileCapture`.
- **Shutdown:** reject mutations, cancel recovery, and stop the session. The tray's **Quit Recount Completely** action shuts down capture locally and requests dashboard exit. Electron quit events and process termination signals close the recorder's resource scope; native clients do not have a shutdown RPC.

Each collector session has a scope that owns the child and its queries; closing it terminates the child and cancels outstanding queries. Query results are awaited outside the recorder lock so slow history requests cannot block pause or shutdown.

## Application lifecycle and request path

[Application composition](src/application/main/composition.ts) wires the window, recorder connection, and IPC. [Lifecycle](src/application/main/lifecycle.ts) owns ready/open/activate/quit; [register-ipc](src/application/main/register-ipc.ts) owns scoped handlers and sender validation. [Preload](src/application/preload/main.ts) exposes the narrow bridge; [renderer composition](src/application/renderer/main.tsx) supplies the host capability to shared UI.

`launchApplication()` spawns another process. [shared/application-process.ts](src/shared/application-process.ts) owns application launch and quit requests, including the private singleton-message flag. [shared/paths.ts](src/shared/paths.ts) owns data-directory configuration and separate Electron profile paths for both runtimes.

Each native process enters Effect once in [src/main.ts](src/main.ts). [shared/bootstrap.ts](src/shared/bootstrap.ts) establishes the profile and singleton synchronously, and startup registers early listeners before waiting for readiness or loading the recorder bundle. The same root fiber owns the process lifetime and exits only after scope cleanup. Electron callbacks use scoped `FiberSet` runners that capture the process context, and in-flight IPC requests are interrupted during scope cleanup. Recorder construction publishes controls before capture acquisition; power listeners attach and sample lock state before initial startup. Pending acquisition can be cancelled by lock, suspend, disable, or shutdown. Configuration, paths, filesystem operations, and child processes use Effect facilities; pure calculations stay ordinary JavaScript. Dashboard launches deliberately unreference their detached children so recorder scope cleanup does not terminate the application.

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

For example, `getCaptureStatus` calls `window.recount.recordedActivity.getCaptureStatus()` through the renderer adapter. Preload invokes the channel, the application main process validates the sender and forwards the request, and the recorder produces its status. `captureEnabled` is the saved on/off choice; `captureState` describes local capture readiness, not proof that new observations are arriving. `retryCapture` retries eligible capture without changing that choice, including leaving disabled capture disabled. The application main process owns discovery, authentication, and transport-error translation through [the rediscovering recorder client](src/shared/recorder-connection/client.ts). RPC uses buffered JSON over loopback HTTP and reads discovery on each call after recorder restarts. The renderer does not connect directly to the recorder. Restart the recorder after contract changes.

The Recorded Activity summary interface exposes only product-shaped screen activity summaries: app/window metadata, frame counts, estimated active time, and the requested range. [The native Screenpipe adapter](src/recorder/screenpipe/activity-summary.ts) owns the pinned response decoder and explicit mapping; audio, captured text, memories, guidance, and provider status fields are excluded from summary responses. Unavailable history reports `disabled` or `captureUnavailable`, without exposing collector-specific failure names.

Work Suggestions return supporting evidence, including captured text, to the local renderer through Electron IPC. Recorded Activity and suggestion evidence stay on-device and are not sent to the backend or external services. Approving a suggestion sends only the edited Time Entry start/stop and Project/Activity fields to the authoritative server workflow.

[shared/recorded-activity-contracts.ts](src/shared/recorded-activity-contracts.ts) defines each operation's payload, success, and expected-error schemas once, using browser-safe schemas from `@recount/app-ui/host`, and owns the native-only evidence schemas. The IPC and RPC declarations bind them explicitly to their transports. Both use the same request objects (`{ query }` and `{ enabled: boolean }`); operations without input declare `payload: Schema.Void` and take no arguments. The IPC helper handles Electron's argument tuples internally and encodes replies for structured clone. Effect RPC supplies its own transport encoding and additionally exposes evidence reads only to native clients. Each transport validates incoming data; the contracts themselves do not execute requests.

In this codebase, `ipc` names Electron's renderer-to-main transport; `rpc` names Effect RPC over authenticated loopback HTTP to the independent recorder. RPC means invoking an operation across a communication seam, so the renderer's request/reply calls are also RPC in the general sense.

The [window owner](src/application/main/main-window.ts) enables sandboxing/context isolation, disables Node integration, and denies renderer permission requests and checks. Packaged builds ignore the dev-server setting. Main-frame navigation permits only the configured development origin; other navigation is blocked, and pop-ups are denied. Validated HTTP(S)/mailto targets can open externally through [the URL validator](src/application/main/window-security.ts). This is a small navigation policy, not an all-network firewall or full Electron security audit; redirect/subframe, CSP, packaging, and broader IPC security remain separate review concerns. [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security).

Focused behavior tests stay beside their source, including recorder and application main process lifecycle tests with substituted dependencies. Tests of collaboration between real implementations live under `tests/`; the opt-in smoke test exercises the pinned Screenpipe executable. Reusable [test services](tests/services) and the [real recorder RPC harness](tests/harness/recorder-rpc.ts) keep repeated setup scoped and explicit; [test support](../../docs/guides/testing.md) explains their interfaces. See the test placement convention in the root `AGENTS.md`.

### Verification limits

Prefer tests of observable behavior through real local implementations over repeated forwarding checks or mocks that define the lifetime guarantees being asserted. Type checking and builds verify declarations and bundle entry points; they are not runtime integration tests.

- **Electron process lifetime:** the packaged smoke test launches real application and recorder processes, checks renderer/preload IPC and recorder RPC, and verifies recorder survival after the application exits with capture disabled. Its synthetic H.265 encode/probe/frame-extraction check verifies the bundled FFmpeg tools without screen capture. Enabled capture after closing the application, tray-launched application survival after recorder exit, and packaged singleton quit messages still require verification with the built product.
- **Native classifier:** the adapter tests exercise framing, validation, and cleanup with supplied process streams, not Apple's model or real OS process termination. Building the Swift helper verifies compilation only; availability, inference quality, and actual cancellation/cleanup need on-device verification.
- **Pinned chronological evidence:** mocked HTTP tests cover pagination integrity and request bounds. The opt-in Screenpipe smoke test checks aggregate capture/pause behavior, not chronological `/search` completeness, focus semantics, or pagination against a revision-verified collector. That remains a verification gap.
- **Session-test timing:** the real Bun sidecar tests have intermittently exceeded their five-second test budgets on this development machine. A successful retry does not establish reliability. Record the flake rather than weakening cleanup assertions or silently extending timeouts.

## Development and builds

- `vp run @recount/desktop#dev` builds both runtimes, then starts the renderer dev server and the independent recorder.
- `vp run @recount/desktop#dev:application` starts only the renderer dev server.
- `vp run @recount/desktop#dev:recorder` builds and starts only the recorder.
- `vp run @recount/desktop#start:recorder` starts an already built recorder with `electron . --recorder`.
- `vp run @recount/desktop#build-screenpipe:dev` stages the faster incremental development collector.
- `vp run @recount/desktop#build-screenpipe` builds the full release of the local fork in `apps/desktop/native/screenpipe/` with persistent Cargo artifacts; see the [build guide](scripts/screenpipe/README.md).
- `vp run @recount/desktop#build-work-classifier` builds the optional Apple Work Classifier at `resources/work-classifier/recount-work-classifier`. This is an explicit development prerequisite requiring Xcode with the macOS 26 SDK; ordinary desktop builds do not compile or provision it. Recount still works without it.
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

A successful request does not prove startup succeeded: reconciliation catches startup failures and returns `captureState: "failed"`, possibly with automatic recovery scheduled. UI callers must inspect returned status as well as request errors. Keep retry separate so recovery cannot accidentally enable capture or depend on preference storage. [Recorder implementation](src/recorder/recorder.ts), [capture controls](../../packages/app-ui/src/routes/_authenticated/_workspace/$workspaceSlug/settings/recorder/-components/capture-controls.tsx).

Recorded Activity is queried through the running Screenpipe HTTP API. Disabling capture stops Screenpipe and temporarily makes history unavailable. Recount does not read the Screenpipe database directly. Keeping queries available while capture is disabled is deferred to a future change in the pinned Screenpipe fork.

Activity-summary queries require explicit start and end dates throughout the host contract, IPC, and recorder RPC. The UI requests the last 24 hours; the Screenpipe client forwards those bounds without defaults.

## Local Work Suggestions (experimental Mac MVP)

The calendar shows confirmed entries alongside a separate suggestion review column. Generation is explicit, scoped to the selected Workspace and calendar day/time zone, including already recorded periods. Suggestions and captured evidence remain in memory and are discarded on scope changes or leaving the calendar. Individual review seeds the existing editable Time Entry form. Approval sends only start/stop and Project/Activity fields to the authoritative server workflow; overlapping entries can be approved through the same create action and never replace existing records.

Ownership starts at [the application host](src/application/main/work-suggestions/host.ts). The application runtime owns chronological history access, deterministic candidate preparation, native classification, validation, progress, cancellation, and classifier cleanup. Interface owns browser-safe [capability schemas](../../packages/app-ui/src/host/work-suggestions.ts) and review UI/state only. Chronological observations use a native-only recorder RPC operation, not a new renderer history API. The recorder continues to own capture independently; generation never enables disabled capture.

The pinned `/search` adapter explicitly disables cloud/frame inclusion, fixes UTC bounds, reads every OCR page, and verifies a second complete read agrees. Pagination drift, duplicate/missing rows, invalid responses, or limits fail the run rather than producing partial evidence. Requests accept any finite, positive-length interval without a range-length cap; the review UI defaults to a selected day. Bounds are exclusive at the upper edge. This is drift detection over offset pagination, not a transactional Screenpipe snapshot. Read limits are 100,000 rows/50 MB per pass; the recorder connection retains its 45-second deadline.

Preparation uses provisional two-minute capture-gap/sustained-switch thresholds, a one-minute minimum block, and a 30-minute classification-block cap. Only focused observations support candidates; competing focused contexts on distinct displays within a provisional one-second capture-skew window are left unassigned. Display identity remains in inspectable evidence. Intervals end at observations rather than extrapolating work across substantial gaps. Original evidence stays inspectable; inference uses explicit first/middle/last distinct samples and bounded OCR excerpts. Adjacent identical classifications merge across gaps of at most two minutes, including brief ambiguous observations when a Project or Activity is identified. Background observations do not interrupt merging. When both classifications are unknown, the boundary observations must match in app, window, and URL before merging. Different contexts and substantial capture gaps stay separate. After merging, suggestions shorter than ten minutes are omitted and their time remains unassigned.

[The Swift Work Classifier](native/work-classifier.swift) uses only Foundation Models' on-device `SystemLanguageModel.default`, no tools, hosted fallback, or independently packaged weights. [Its native adapter](src/application/main/work-suggestions/apple-work-classifier.ts) owns the process protocol and lifetime; [the generation workflow](src/application/main/work-suggestions/workflow.ts) receives an injected `classify` operation and owns validation and interval assembly. The application starts one classifier on demand per run with bounded NDJSON messages over child-process pipes and a fresh model session per block. There is no separate availability probe; the classifier checks availability when handling a classification request and returns `unavailable` if the OS or model is unsupported or not ready. The SDK exposes no tokenizer/context-size API; conservative UTF-8 byte budgeting reserves schema/instruction/output headroom within the documented 4,096-token context. Catalogs use short request-local keys mapped back to original IDs, and representative evidence uses a named table to avoid repeated field labels. All catalog names and the selected excerpts remain present. Oversized requests fail; the classifier never retries with silently truncated input. Single-block and whole-run safety deadlines are 60 seconds and five minutes, not established performance acceptance criteria.

The helper is built explicitly for development and included in the ad-hoc-signed local/CI package. Compilation and package presence do not verify model availability, inference quality or cancellation on supported devices; production signing remains release work. On the development 16 GB Apple Silicon Mac, one local day containing 8,508 observations yielded 39 candidates and completed evidence verification/classification in approximately 62 seconds, using a small synthetic catalog. This is feasibility only: the running collector lacked a revision stamp, accuracy was not measured, and peak RAM/battery impact and broad device qualification remain unverified. Clef comparison, learning from corrections, persistence, bulk approval, and background generation remain deferred.

Data lives under Electron's app-data directory in `Recount`. `RECOUNT_DESKTOP_DATA_DIR` isolates data and the recorder Electron profile for tests. The recorder and application main process never share a Chromium profile.

## Distribution work still required

Local Apple Silicon packaging assembles the renderer, launcher, recorder and native resources into one ad-hoc-signed product; see the [packaging guide](scripts/screenpipe/README.md#packaging-and-ci). Production signing, publishing and coordinated updates remain release work. Both runtime roles use the same executable; login registration uses `--recorder`, and macOS login launches select recorder mode. A separate application main process executable configuration is unnecessary. The native collector belongs at `screenpipe/<platform>/screenpipe[.exe]` under Electron's resources path.

The login toggle is enabled only in packaged macOS/Windows builds. Linux login registration, signed helper identities, OS-disabled background execution, coordinated updates/uninstall, and crash-safe native process-tree supervision remain distribution requirements. The collector watches the recorder PID from early initialization, requests shutdown on parent loss, and exits if cleanup stalls. This bounds collector lifetime after a recorder crash or SIGKILL; complete process-tree supervision remains separate release work.

## Screenpipe authentication and security

The recorder generates a random token each time it starts Screenpipe, passes it through `SCREENPIPE_API_KEY`, and sends it as `Authorization: Bearer <token>` on local HTTP requests. The token is not exposed to the app renderer and requires no Screenpipe account. Screenpipe binds to loopback by default.

This does not protect every endpoint or keep the token exclusively in memory:

- Screenpipe mirrors the supplied token into its SQLite secret store, normally in plaintext unless encryption is enabled.
- The pinned server exempts `/frames/*` from authentication, alongside `/health` and other routes. Frame handlers can return captured screenshots without a token.

Before distributing Recount, require authentication for sensitive frame endpoints in the pinned fork, audit the remaining exemptions, and verify access permissions on the recording directory.

These findings were checked against snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final approved MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Apply hardening to the pinned fork; do not upgrade beyond the approved revision without explicit human approval and a licensing review.

Desktop owns the nested [Screenpipe Cargo workspace](native/screenpipe/UPSTREAM.md), native packaging and release preparation. See [build, CI and packaged smoke guidance](scripts/screenpipe/README.md#packaging-and-ci).
