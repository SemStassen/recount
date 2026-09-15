# Recount Desktop

One workspace package contains two independently running Electron runtimes:

- `src/main.ts` selects the process role: dashboard by default, tracker with `--tracker` or a macOS login launch.
- `src/app` owns the dashboard, renderer, preload, and renderer IPC.
- `src/tracker` owns capture, authorization, recorded history, and the tray. Its files are organized by responsibility (see below).
- `src/connection` owns the Effect RPC definitions, typed authenticated client, and filesystem discovery shared by the runtimes. RPC uses buffered JSON over loopback HTTP; Electron IPC remains the renderer bridge. Discovery is read on each call to reconnect after tracker restarts, and descriptor version 2 rejects the earlier custom protocol.
- `packages/interface/src/platform/screen-observation.ts` owns the browser-safe operations, results, and errors required by the UI, exported through `@recount/interface/platform`. Desktop supplies the implementation; its local protocol reuses these schemas directly.

The processes retain separate Electron profiles and singleton locks. Closing, quitting, or crashing the dashboard leaves tracking running. The tracker tray offers **Quit Recount Completely**. Launching the dashboard from the tray starts another process from this same package.

## Tracker structure

```text
src/tracker/
  main.ts             Electron startup, singleton ownership, and process exit
  composition.ts      Configuration and layer wiring
  coordinator.ts      Eligibility, authorization lifecycle, recovery decisions, and history access
  collector.ts        Private owner of the session, exit monitor, and query lifetime
  credentials.ts      Encrypted credential persistence and backend verification
  preference-store.ts Atomic preference persistence and legacy-file restoration
  tray.ts             Status menu, login toggle, and dashboard launch
  power-events.ts     Suspend, lock, resume, and unlock handling
  stop.ts             Command-line client for requesting a complete stop
  rpc/
    server.ts         Authenticated loopback server and discovery file
    handlers.ts       Request dispatch and caller-facing error translation
    shutdown.ts       Wait for the shutdown response before process exit
  screenpipe/
    session.ts        Scoped acquisition of one ready Screenpipe process
    client.ts         Screenpipe health and activity queries
```

Tray controls and RPC handlers call `TrackerCoordinator`; power events suspend capture and refresh authorization before resuming. The coordinator calls `TrackerCredentials` to verify credentials, then applies the result under its own lock. `TrackerPreferenceStore` restores only capture preference. Legacy `tracker-state.json` files remain readable; authorization snapshots are ignored, and subsequent preference writes omit them. `composition.ts` configures and connects the runtime.

### Reading the tracker

Start with `coordinator.ts`. Its state distinguishes what the user wants (capture preference), what the backend permits (verified authorization), and what the machine is doing (power and collector state). Its workflows share one lock so sign-out, wake-up, and recovery cannot independently decide to restart recording.

- **Enable:** persist preference, then reconcile eligibility. Start only when authorized, awake, unlocked, and open for work. Pause stops the session before saving, so a disk failure cannot leave recording running.
- **Sign out:** invalidate the credential version, revoke authority, stop the session, and attempt encrypted credential deletion even if cleanup fails. Late verification from the old credential is ignored.
- **Wake:** clear the relevant sleep/lock flag, block capture while checking credentials, and verify that the wake cycle is still current before resuming. A check begun before suspension cannot replace the new wake check.
- **Collector exit:** `collector.ts` checks session identity under the coordinator's serialization and reports unexpected exit. The coordinator owns the retry budget and rechecks eligibility before retrying.
- **Shutdown:** reject mutations, invalidate verification, interrupt owned background work, and stop the session. RPC shutdown additionally waits for a buffered response before the host exits.

The collector is a private resource-owning factory, not an independently synchronized service. Composition or tests supply its session acquisition Effect. Each session has a scope that owns the child and its queries; closing it terminates the child and cancels outstanding queries. Query results are awaited outside the coordinator lock so slow history requests cannot block sign-out.

Authorization stays in memory and is reverified from encrypted credentials after restart. Refresh and expiry do not write preference files. Verification fibers carry credential and suspension versions together to prevent stale work from undoing newer decisions.

## Dashboard and connection structure

- `app/main.ts` establishes the profile and singleton before readiness, installs menu and second-instance handling, and launches the scoped runtime.
- `app/lifecycle.ts` tells the ready-to-quit story: open the window, handle activation, wait for quit, and stop IPC before scoped cleanup finishes.
- `app/composition.ts` supplies the native window, tracker connection, and IPC registration.
- `app/main-window.ts` owns the window, navigation policy, and trusted sender identity.
- `app/ipc.ts` owns registration, sender validation, and cleanup. `app/screen-observation/ipc.ts` owns feature payloads, HTTP-only session-cookie lookup, and reply translation.
- `connection/protocol.ts` defines operations; `discovery.ts` defines the shared descriptor; `client.ts` rereads discovery and authenticates each call.

A UI operation follows this path:

```text
shared UI capability → screen-observation/desktop-adapter.ts
  → preload.ts → screen-observation/ipc.ts (via app/ipc.ts registration)
  → connection/client.ts → tracker/rpc/handlers.ts
  → tracker/coordinator.ts → tracker/collector.ts → Screenpipe session
```

Preload exposes a narrow Electron bridge; the renderer adapter decodes its replies into browser-safe Effects. Request validation and error translation stay at transport seams.

Cross-file tracker tests and shared fixtures live in `tests/tracker`. The process lifecycle test uses `tests/tracker/test-fixtures/tracker-host.ts`, a headless host with fake authorization; the opt-in smoke test exercises the pinned Screenpipe executable. See the test placement convention in the root `AGENTS.md`.

## Development and builds

- `vp run @recount/desktop#dev` builds both runtimes, then starts the dashboard dev server and the independent tracker.
- `vp run @recount/desktop#dev:app` starts only the dashboard dev server.
- `vp run @recount/desktop#dev:tracker` builds and starts only the tracker.
- `vp run @recount/desktop#start:tracker` starts an already built tracker with `electron . --tracker`.
- `vp run @recount/desktop#stop-tracker` asks the tracker to stop.
- `vp run @recount/desktop#build-screenpipe` builds the approved native snapshot separately.
- `vp run @recount/desktop#build` builds the renderer/dashboard in `dist` and `dist-electron`, and the tracker in `dist-tracker`.
- `vp run @recount/desktop#test` runs both runtimes' tests; actual capture requires explicit `RUN_SCREENPIPE_SMOKE=1` opt-in.

The renderer requests authorization synchronization. The dashboard main process reads the HTTP-only session cookie from Electron, and the tracker verifies it with the configured backend. Renderer-supplied identity and expiry are never authority.

## Ownership

The Electron singleton lock is held until cleanup finishes. Capture preference is persisted independently of process state. Pause and sign-out stop capture even if saving fails; shutdown rejects subsequent mutations. Collector failures receive at most three automatic attempts, spaced one, two, and three seconds apart, until a user preference change or explicit retry resets the budget. Suspend and lock stop capture without changing preference. Resume/unlock first refresh authorization and re-evaluate eligibility.

Recorded Activity is queried through the running Screenpipe HTTP API. Pausing capture stops Screenpipe and temporarily makes history unavailable; sign-out also blocks access. Recount does not read the Screenpipe database directly. Keeping queries available while capture is paused is deferred to a future change in the pinned Screenpipe fork.

The tracker starts signed out until its own backend session check succeeds. Session credentials arrive from the dashboard main process over authenticated loopback IPC and are persisted with Electron `safeStorage`. Plaintext fallback storage is rejected. Verification runs at launch, once per minute, and on resume. Temporary verification failures preserve an existing authorization only until its verified expiry. Confirmed invalidation stops capture and removes credentials. `RECOUNT_SERVER_URL` overrides the backend URL compiled from the desktop Vite env.

Data lives under Electron's app-data directory in `Recount` (macOS retains the existing Application Support location). `RECOUNT_DESKTOP_DATA_DIR` isolates data and the tracker Electron profile for tests. Windows/Linux installations using the earlier experimental paths must migrate their data explicitly. The tracker and dashboard never share a Chromium profile.

## Distribution work still required

Package the renderer, launcher, and tracker as one versioned product. Both process roles use the same executable; Windows login registration passes `--tracker`, and macOS login launches select tracker mode. A separate dashboard executable configuration is unnecessary. The native collector belongs at `screenpipe/<platform>/screenpipe[.exe]` under Electron's resources path.

The login toggle is enabled only in packaged macOS/Windows builds. Linux login registration, signed helper identities, OS-disabled background execution, coordinated updates/uninstall, and crash-safe native process-tree supervision remain distribution requirements. Graceful scope cleanup does not cover SIGKILL.

## Screenpipe authentication and security

The tracker generates a random token each time it starts Screenpipe, passes it through `SCREENPIPE_API_KEY`, and sends it as `Authorization: Bearer <token>` on local HTTP requests. The token is not exposed to the app renderer and requires no Screenpipe account. Screenpipe binds to loopback by default.

This does not protect every endpoint or keep the token exclusively in memory:

- Screenpipe mirrors the supplied token into its SQLite secret store, normally in plaintext unless encryption is enabled.
- The pinned server exempts `/frames/*` from authentication, alongside `/health` and other routes. Frame handlers can return captured screenshots without a token.

Before distributing Recount, require authentication for sensitive frame endpoints in the pinned fork, audit the remaining exemptions, and verify access permissions on the recording directory.

These findings were checked against snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final approved MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Apply hardening to the pinned fork; do not upgrade beyond the approved revision without explicit human approval and a licensing review.
