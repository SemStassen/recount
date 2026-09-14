# Recount Desktop

The desktop package contains two independently scoped runtimes under one application package:

- `src/app` owns Electron, the window, renderer, preload, and renderer IPC.
- `src/tracker` owns capture preference, authorization, Screenpipe, and its authenticated loopback transport.

Closing the app unregisters Electron IPC and closes the window without stopping the tracker. The app reconnects to the tracker's user-local socket; it does not start capture or own Screenpipe.

Run both runtimes with `vp run @recount/desktop#dev`. They can also run independently with `vp run @recount/desktop#dev:app` and `vp run @recount/desktop#dev:tracker`. Use `vp run @recount/desktop#stop-tracker` for a complete tracker stop.

## Tracker lifetime

The tracker stores Capture Preference and a non-secret authorization lease independently of Workspace selection. Its random IPC bearer token is separate from User authorization.

`ScreenpipeSession` and `ScreenpipeClient` belong to a shorter capture-session lifetime. An enabled Capture Preference plus current User authorization builds a fresh session scope; pausing capture or revoking authorization closes that scope. Closing a session requests graceful process termination, then forces termination after three seconds if Screenpipe has not exited.

The tracker chooses a port and token, builds its authenticated client layer in the same scope, validates Screenpipe's complete activity-summary response, and maps it to the small host interface before crossing the validated IPC bridge.

See the [Screenpipe build and API pipeline](scripts/screenpipe/README.md) for native build commands, generated types, and the approved licensing boundary.

## Screenpipe authentication and security

The tracker generates a random token each time it starts Screenpipe, passes it through `SCREENPIPE_API_KEY`, and sends it as `Authorization: Bearer <token>` on local HTTP requests. The token is not exposed to the app renderer and requires no Screenpipe account. Screenpipe binds to loopback by default.

This does not protect every endpoint or keep the token exclusively in memory:

- Screenpipe mirrors the supplied token into its SQLite secret store, normally in plaintext unless encryption is enabled.
- The pinned server exempts `/frames/*` from authentication, alongside `/health` and other routes. Frame handlers can return captured screenshots without a token.

Before distributing Recount, require authentication for sensitive frame endpoints in the pinned fork, audit the remaining exemptions, and verify access permissions on the recording directory.

These findings were checked against snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final approved MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Apply hardening to the pinned fork; do not upgrade beyond the approved revision without explicit human approval and a licensing review.
