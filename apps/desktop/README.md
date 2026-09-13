# Recount Desktop

See the [Screenpipe build and API pipeline](scripts/screenpipe/README.md) for native build commands and generated API types.

## Runtime composition

`src/dashboard/` is the Electron dashboard app: its composition root, window, renderer, preload, and dashboard IPC. `src/tracker/` is the independent tracker app and owns Screen Capture. Screenpipe is an implementation detail under `src/tracker/screenpipe/`.

There are three resource lifetimes:

- **Dashboard:** `MainWindow` and `DesktopIpc`. Quitting this process unregisters Electron IPC and closes the window without stopping capture.
- **Tracker:** the authenticated local IPC server, Capture Preference, authorization lease, and collector controller. `vp run @recount/desktop#dev:tracker` launches it independently; `vp run @recount/desktop#stop-tracker` performs a complete stop without changing the preference.
- **Capture session:** `Screenpipe` and `ScreenpipeClient`. An enabled Capture Preference plus current User authorization builds a fresh session scope; pausing capture or revoking authorization closes that scope. The tracker chooses a port and token, then builds its authenticated client layer in the same scope. It validates Screenpipe's complete activity-summary wire response, then maps it to the deliberately small host interface before crossing the validated IPC bridge.

Building `DesktopLayer` does not start capture or own Screenpipe. It reconnects to the tracker's user-local socket. The tracker stores preference and a non-secret authorization lease independently of Workspace selection; its random IPC bearer token is separate from User authorization. Keeping the Screenpipe session layer behind the tracker controller preserves opt-in capture, retry, and cleanup semantics.

Closing a capture session requests graceful process termination, then forces termination after three seconds if Screenpipe has not exited. This applies to pausing capture, sign-out, confirmed authorization expiry, failed startup cleanup, and complete tracker shutdown. Dashboard exit does not close the capture session.

## Screenpipe authentication and security

The independent tracker generates a random token each time it starts Screenpipe, passes it through `SCREENPIPE_API_KEY`, and sends it as `Authorization: Bearer <token>` on local HTTP requests. The token is not exposed to the dashboard renderer and requires no Screenpipe account. Screenpipe binds to loopback by default. This Screenpipe token is also distinct from the tracker's random local-IPC bearer token and from User capture authorization.

This uses the authentication mechanism provided by the pinned Screenpipe snapshot, but it does not protect every endpoint or keep the token exclusively in memory:

- Screenpipe mirrors the supplied token into its SQLite secret store, normally in plaintext unless encryption is enabled. Token rotation on startup does not protect against software that can read the recording directory or process memory.
- The pinned server exempts `/frames/*` from authentication, alongside `/health` and other routes. Frame handlers can return captured screenshots without a token, so another local process can access those endpoints even though `/search` requires authentication.

Before distributing Recount, require authentication for sensitive frame endpoints in the pinned fork, audit the remaining exemptions, and verify access permissions on the recording directory. Keep the current token mechanism; the main gap is incomplete authentication enforcement in Screenpipe.

These findings were checked against snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final approved MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Relevant upstream files are `crates/screenpipe-engine/src/auth_key.rs`, `src/server.rs`, and `src/routes/frames.rs`. Apply any hardening to the pinned fork; do not upgrade beyond the approved revision without explicit human approval and a licensing review.
