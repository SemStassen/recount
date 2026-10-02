# Recount Desktop

Read [ADR-0007](../../docs/adr/0007-separate-capture-intent-from-history-availability.md) for the accepted lifetime and local-ownership decision. This guide maps its current implementation and outstanding distribution work. Shared domain execution follows [the architecture guide](../../docs/module-and-runtime-architecture.md); the desktop tracker is separate from the deferred client command runtime.

One workspace package contains two independently running Electron runtimes:

- `src/main.ts` selects the process role: desktop main process by default, tracker process with `--tracker` or a macOS login launch.
- The role launcher calls `startDesktop()` from `src/desktop/start.ts` or `startTracker()` from `src/tracker/start.ts`. The tracker wrapper loads its separately built runtime and calls that runtime's `startTracker()`; importing `src/tracker/main.ts` alone does not start it.
- `src/desktop` owns the desktop app. Its `main/`, `preload/`, and `renderer/` directories make execution context explicit; `bridge/` holds the Electron-free IPC contracts and codecs.
- `src/tracker` owns capture, local recorded history, and the tray. Its files are organized by responsibility (see below).
- `src/shared` contains cross-runtime desktop infrastructure and contracts. Runtime-specific code stays in `desktop` or `tracker`; shared modules do not import either runtime. Shared desktop code may depend on Electron or Node and is distinct from the browser-safe UI interfaces.
- `src/shared/tracker-connection` owns the Effect RPC definitions, typed authenticated client, and filesystem discovery shared by the runtimes. RPC uses buffered JSON over loopback HTTP; Electron IPC remains the renderer bridge. Discovery is read on each call to reconnect after tracker restarts. The descriptor stays at version 1 during pre-release development; restart the tracker after contract changes.
- `packages/interface/src/platform/screen-observation.ts` owns the browser-safe operations, results, and errors required by the UI, exported through `@recount/interface/platform`. Desktop supplies the implementation; its local protocol reuses these schemas directly.

The processes retain separate Electron profiles and singleton locks. Closing, quitting, or crashing the desktop app leaves tracking running. The tracker tray offers **Quit Recount Completely**. Opening the desktop app from the tray starts another process from this same package.

## Process terminology

| Name | Meaning |
| --- | --- |
| **Desktop main process** | Creates windows and owns native integrations |
| **Renderer** | Runs the UI from `packages/interface` |
| **Preload** | Exposes the desktop bridge to the renderer; runs in the renderer process in an isolated context |
| **Tracker process** | Independently owns capture and history |

Use these names for runtime responsibilities. “Dashboard” refers to the product UI, including **Open Dashboard** and **Quit Dashboard** menu labels. Existing Electron app and profile names and the private `--quit-dashboard` flag retain “Dashboard” for compatibility. The desktop main process and renderer are separate processes within the same desktop app; preload is not a separate process.

## Tracker structure

```text
src/tracker/
  start.ts            Load the separately built tracker and start its runtime
  main.ts             Electron startup, singleton ownership, and process exit
  composition.ts      Configuration and layer wiring
  tracker.ts          Capture preference, power state, recovery decisions, and history access
  collector.ts        Private owner of the session, exit monitor, and query lifetime
  preference-store.ts Atomic preference persistence and legacy-file restoration
  tray.ts             Status presentation, login toggle, and scoped tray controls
  power-events.ts     Suspend, lock, resume, and unlock handling
  rpc/
    server.ts         Authenticated loopback server and discovery file
    handlers.ts       Request dispatch and caller-facing error translation
    shutdown.ts       Wait for the shutdown response before process exit
  screenpipe/
    session.ts        Scoped acquisition of one ready Screenpipe process
    client.ts         Screenpipe health and activity queries
```

Tray controls and RPC handlers call `Tracker`; power events suspend capture and re-evaluate local eligibility before resuming. `TrackerPreferenceStore` restores capture preference. Legacy `tracker-state.json` files remain readable; obsolete fields are ignored, and subsequent preference writes omit them. `composition.ts` configures and connects the runtime.

### Reading the tracker

Start with [tracker.ts](src/tracker/tracker.ts). Its state distinguishes what the user wants (capture preference) from what the machine is doing (power and collector state). Its workflows share one lock so pause, wake-up, and recovery cannot independently decide to restart capture.

- **Startup:** restore preference, defaulting to paused. Enabled capture starts without a UI session or backend request.
- **Enable:** persist preference, then start when awake, unlocked, and open for work. Pause stops the session before saving, so a disk failure cannot leave capture running.
- **Wake:** clear the relevant sleep/lock flag and reconcile. Capture waits until both sleeping and locked flags are cleared.
- **Collector exit:** `collector.ts` checks session identity under the tracker's serialization and reports unexpected exit. The tracker owns the retry budget and rechecks eligibility before retrying through `reconcileCapture`.
- **Shutdown:** reject mutations, cancel recovery, and stop the session. RPC shutdown additionally waits for its own buffered response before the host exits; `RpcShutdown` owns this response gate, while `Tracker.shutdown` stops capture. Its `withResponse` workflow supplies a private response-local marker to the RPC handlers. Unrelated responses cannot release the gate; a batch containing shutdown waits until the entire response is buffered. This is not an acknowledgement that the client received the reply.

Each collector session has a scope that owns the child and its queries; closing it terminates the child and cancels outstanding queries. Query results are awaited outside the tracker lock so slow history requests cannot block pause or shutdown.

## Reading the desktop app

```text
src/desktop/
  start.ts                         Electron startup and singleton ownership
  main/
    composition.ts                 Native window, tracker connection, and IPC wiring
    lifecycle.ts                   Ready, open, activate, and quit workflow
    main-window.ts                 Window creation, focus, navigation, and sender identity
    register-ipc.ts                Scoped registration and trusted-sender validation
    screen-observation-handlers.ts Tracker forwarding and transport-error translation
  preload/
    main.ts                        Expose the narrow window.recount bridge
    invoke-ipc.ts                  Typed Electron invocation
  renderer/
    main.tsx                       Compose the host capability and mount shared UI
    screen-observation.ts          Implement the browser-safe UI capability
    window.d.ts                    Declare window.recount
  bridge/
    desktop-bridge.ts              Bridge and channel types inferred from operations
    screen-observation-ipc.ts      Electron channels and request/reply contracts
    define-ipc-operation.ts        Shared IPC validation and encoding implementation
```

Start with [main/lifecycle.ts](src/desktop/main/lifecycle.ts) for window lifetime, or [renderer/screen-observation.ts](src/desktop/renderer/screen-observation.ts) for a UI operation. [start.ts](src/desktop/start.ts) establishes the profile and singleton before readiness. Scope cleanup unregisters IPC handlers and destroys the window before process exit. `MainWindow.openOrFocus` creates one window or restores, shows, and focuses the existing window; callers do not check window existence.

[desktop/start.ts](src/desktop/start.ts) and [tracker/start.ts](src/tracker/start.ts) start the selected runtime in the current process. Desktop startup is already bundled; tracker startup loads its separately built runtime. `launchDesktop()` spawns another process. [shared/desktop-process.ts](src/shared/desktop-process.ts) owns desktop launch and quit requests, including the private singleton-message flag. [shared/paths.ts](src/shared/paths.ts) owns data-directory configuration and separate Electron profile paths. The command-line stop client lives in [scripts/stop-tracker.ts](scripts/stop-tracker.ts).

### Follow a screen-observation request

```text
Shared UI
  → desktop/renderer/screen-observation.ts
  → desktop/preload/main.ts
  │ Electron IPC: desktop/bridge/screen-observation-ipc.ts
  → desktop/main/register-ipc.ts
  → desktop/main/screen-observation-handlers.ts
  → shared/tracker-connection/client.ts
  │ Effect RPC over loopback HTTP: shared/tracker-connection/rpc-contract.ts
  → tracker/rpc/handlers.ts
  → tracker/tracker.ts → tracker/collector.ts → Screenpipe
```

For example, `getCaptureStatus` calls `window.recount.screenObservation.getCaptureStatus()` through the renderer adapter. Preload invokes the channel, the desktop main process validates the sender and forwards the request, and the tracker produces its status. `capturePreference` is saved intent; `screenpipeState` describes the sidecar's lifecycle, not verified recording health. `retryScreenpipeStartup` retries starting the sidecar without changing that preference. The desktop main process owns discovery, authentication, and transport-error translation; the renderer does not connect directly to the tracker.

[shared/contracts.ts](src/shared/contracts.ts) defines each operation's payload, success, and expected-error schemas once, using browser-safe schemas from `@recount/interface/platform`. The IPC and RPC declarations bind them explicitly to their transports. Both use the same request objects (`{ query }` and `{ preference }`); operations without input declare `payload: Schema.Void` and take no arguments. The IPC helper handles Electron's argument tuples internally and encodes replies for structured clone. Effect RPC supplies its own transport encoding and additionally exposes `shutdown` only to native clients. Each transport validates incoming data; the contracts themselves do not execute requests.

In this codebase, `ipc` names Electron's renderer-to-main transport; `rpc` names Effect RPC over authenticated loopback HTTP to the independent tracker. RPC means invoking an operation across a communication seam, so the renderer's request/reply calls are also RPC in the general sense.

Focused behavior tests stay beside their source, including tracker and desktop main process lifecycle tests with substituted dependencies. Tests of collaboration between real implementations live under `tests/`; the opt-in smoke test exercises the pinned Screenpipe executable. See the test placement convention in the root `AGENTS.md`.

## Development and builds

- `vp run @recount/desktop#dev` builds both runtimes, then starts the renderer dev server and the independent tracker.
- `vp run @recount/desktop#dev:app` starts only the renderer dev server.
- `vp run @recount/desktop#dev:tracker` builds and starts only the tracker.
- `vp run @recount/desktop#start:tracker` starts an already built tracker with `electron . --tracker`.
- `vp run @recount/desktop#stop-tracker` asks the tracker to stop.
- `vp run @recount/desktop#build-screenpipe` builds the approved native snapshot separately.
- `vp run @recount/desktop#build` builds the renderer in `dist/renderer`, desktop main process and preload in `dist/electron`, and tracker in `dist/tracker`.
- `vp run @recount/desktop#test` runs both runtimes' tests; actual capture requires explicit `RUN_SCREENPIPE_SMOKE=1` opt-in.

## Ownership

Recorded Activity and capture preference belong to the local OS user on this device. All tracker data stays local, independently of Recount accounts and Workspaces. Sign-in, sign-out, account switching, expired sessions, and backend outages do not affect capture or local history access. The tracker has no backend credential or auth synchronization bridge. Local RPC and Screenpipe requests still authenticate with process-local tokens.

The Electron singleton lock is held until cleanup finishes. Capture preference is persisted independently of process state. Pause stops capture even if saving fails; shutdown rejects subsequent mutations. Collector failures receive at most three automatic attempts, spaced one, two, and three seconds apart, until a user preference change or explicit retry resets the budget. Suspend and lock stop capture without changing preference. Resume/unlock re-evaluate local eligibility.

Recorded Activity is queried through the running Screenpipe HTTP API. Pausing capture stops Screenpipe and temporarily makes history unavailable. Recount does not read the Screenpipe database directly. Keeping queries available while capture is paused is deferred to a future change in the pinned Screenpipe fork.

Activity-summary queries require explicit start and end dates throughout the host contract, IPC, and tracker RPC. The UI requests the last 24 hours; the Screenpipe client forwards those bounds without defaults.

Data lives under Electron's app-data directory in `Recount` (macOS retains the existing Application Support location). `RECOUNT_DESKTOP_DATA_DIR` isolates data and the tracker Electron profile for tests. Windows/Linux installations using the earlier experimental paths must migrate their data explicitly. The tracker and desktop main process never share a Chromium profile.

## Distribution work still required

Package the renderer, launcher, and tracker as one versioned product. Both process roles use the same executable; Windows login registration passes `--tracker`, and macOS login launches select tracker mode. A separate desktop main process executable configuration is unnecessary. The native collector belongs at `screenpipe/<platform>/screenpipe[.exe]` under Electron's resources path.

The login toggle is enabled only in packaged macOS/Windows builds. Linux login registration, signed helper identities, OS-disabled background execution, coordinated updates/uninstall, and crash-safe native process-tree supervision remain distribution requirements. Graceful scope cleanup does not cover SIGKILL.

## Screenpipe authentication and security

The tracker generates a random token each time it starts Screenpipe, passes it through `SCREENPIPE_API_KEY`, and sends it as `Authorization: Bearer <token>` on local HTTP requests. The token is not exposed to the app renderer and requires no Screenpipe account. Screenpipe binds to loopback by default.

This does not protect every endpoint or keep the token exclusively in memory:

- Screenpipe mirrors the supplied token into its SQLite secret store, normally in plaintext unless encryption is enabled.
- The pinned server exempts `/frames/*` from authentication, alongside `/health` and other routes. Frame handlers can return captured screenshots without a token.

Before distributing Recount, require authentication for sensitive frame endpoints in the pinned fork, audit the remaining exemptions, and verify access permissions on the recording directory.

These findings were checked against snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final approved MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Apply hardening to the pinned fork; do not upgrade beyond the approved revision without explicit human approval and a licensing review.
