# Screenpipe Desktop as a Recount Companion

## Question

Should capture be central to Recount while independently installable and runnable, and what can Recount learn from Screenpipe's desktop app?

Researched September 11, 2026. This is source inspection, not a runtime test. Upstream source was read exclusively at approved revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`; no dependency was changed and no implementation was copied. References to current documentation are explicitly marked. The repository's licensing boundary remains binding; this note does not establish redistribution rights for every component, particularly `ee/`.

## Recommendation

**Yes to independent recorder ownership; defer building a second full product.** Recount can make captured activity essential to its value while leaving installation, recording permissions, and the recorder's lifetime independently controllable. A small companion with tray status, pause/resume, settings, and recovery is a sufficient first standalone experience. A second search/AI application is not necessary to prove this model.

This is product judgment, not a demonstrated demand finding. Independence helps people retain control of sensitive capture and reuse one recorder across clients. It also adds installation, compatibility, authentication, updates, and support work. Validate whether users actually want independent capture before investing in a complete parallel product.

## Verified at the Approved Revision

| Area | Finding | Evidence |
| --- | --- | --- |
| Product surface | Tray exposes Chat, Search, Timeline, Settings, recording status, devices, pause/resume, timed pause, and permission recovery. | [Tray implementation](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L603-L856) |
| Server versus capture | Desktop owns a long-lived `ServerCore` (database, HTTP, pipes) and independently stoppable `CaptureSession` (vision, audio, UI). `stop_capture` leaves search and HTTP accessible. | [Recording lifecycle and IPC](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/recording.rs#L5-L9), [stop_capture](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/recording.rs#L273-L299) |
| Closing windows | Closing all windows does not end the application; the exit handler prevents automatic exit so it remains in the tray. | [ExitRequested handler](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/main.rs#L1888-L1898) |
| Explicit quit | “Quit screenpipe” stops capture, shuts down the server, and exits. This is a background desktop application, not evidence of a recorder daemon that survives quitting Screenpipe itself. | [Tray quit](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L1348-L1391) |
| External clients | Local API defaults to port 3030; desktop request construction can add bearer authentication. | [LocalApiContext](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/recording.rs#L25-L65) |
| Capture control boundary | General capture stop/start is Tauri IPC. Inspected engine routing has audio stop/start and HD-session control, but no equivalent general capture pause/resume endpoint. HD stop must not be mistaken for stopping all recording. CLI vision handling only lists monitors. | [Engine API routing](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/crates/screenpipe-engine/src/server.rs#L630-L770), [CLI vision](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/crates/screenpipe-engine/src/cli/vision.rs) |
| Storage | Desktop resolves a configurable data directory, with default described as `~/.screenpipe` or `SCREENPIPE_DATA_DIR`; ServerCore opens `db.sqlite` there and a `data` subdirectory. | [Path resolution](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/config.rs#L27-L47), [Server storage](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/server_core.rs#L104-L109) |
| Permissions | Onboarding has screen capture, microphone, and accessibility permission steps. | [Permissions UI](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/components/onboarding/permissions-step.tsx#L100-L144) |
| Account and entitlement | Desktop capture invokes an entitlement check. Debug builds bypass it; release builds evaluate subscription/entitlement state. Onboarding has sign-in to activate a plan. The free engine must not be conflated with a free, accountless signed desktop distribution. | [Capture gate](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/recording.rs#L74-L80), [Entitlement logic](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1283-L1310), [Login UI](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/apps/screenpipe-app-tauri/components/onboarding/login-gate.tsx#L311-L354) |

The pinned README describes capture, search, visual timeline, REST integration, and standalone CLI installation, but contains inconsistent distribution/account statements: one-time purchase, subscription pricing, and “no account required” coexist. Prefer the specific desktop code above for this architectural investigation; do not treat the README as a verified current purchase offer. [Pinned README](https://github.com/screenpipe/screenpipe/blob/892199f742e46d0c5d9e8c06687b35ca7c2b6547/README.md).

**Current-documentation comparison only:** the official API reference describes `/search`, `/health`, frames, audio, and other endpoints at localhost:3030. This supports the general external-client model, not compatibility with Recount's immutable fork. [Current API overview](https://docs.screenpi.pe/cli-reference).

## Implications for Recount

The useful pattern is three separate lifetimes: **Recount connection**, **companion server**, and **active recording**. Screenpipe's pinned desktop already demonstrates the last two. Recount should not infer recording state from an HTTP 200 or infer history availability from whether it owns a child process.

The pinned desktop's server/capture split lives in Tauri application modules. Recount builds the engine CLI, so that split is a design reference, not proof that Recount's executable already provides those controls. The upstream routing inspection and Recount's generated snapshot also have different surfaces: upstream HD-session routes are not present in the Recount generated specification. Never infer snapshot compatibility from upstream routing alone. The entitlement finding describes application behavior, not a legal conclusion about licensing. Creating a companion need not mean inventing an always-running system daemon: a tray application with a deliberate lifetime is enough to start.

Raw capture belongs to the local person/device and can span several Recount Workspaces. Keep raw history local; only explicitly selected or approved derived work records should enter a chosen Workspace. This recommendation follows Recount's distinction between User and Workspace Member, not an upstream API guarantee. [Recount domain context](../../CONTEXT.md).

## Changes to Make First

1. **Add externally managed connection alongside the owned process.** Store endpoint and credentials in the desktop host; have separate connection and ownership state. Disconnecting or quitting Recount must never stop an externally owned instance. Keep existing owned-process cleanup behavior.
2. **Replace the single enabled interpretation with explicit state.** Distinguish disconnected, connecting, connected, unavailable, unauthorized, and incompatible. Within a connected instance, expose capture state and history availability only when supported by actual evidence. Recount's health client currently treats HTTP success as readiness without using health payload fields.
3. **Query through the connection, not through process ownership.** The current controller prevents queries when observation is disabled; separate this from owning or starting a recorder. A running server may provide history while capture is paused. A stopped server cannot do so without another deliberate query path.
4. **Start with read-only external integration.** Add authentication, version/capability checks, and recovery instructions. Open companion controls for pausing/configuration until a supported capture-control protocol exists. Do not equate audio or HD-session endpoints with full recording control.
5. **Keep the public host capability narrow and browser-safe.** Connection details and local HTTP stay in desktop main. The first slice does not introduce browser-to-localhost support, Electron dependencies into shared interface code, or a generic integration framework.

These local findings are grounded in [controller](../../apps/desktop/src/screen-observation/controller.ts), [process owner](../../apps/desktop/src/screen-observation/screenpipe/process.ts), [HTTP client](../../apps/desktop/src/screen-observation/screenpipe/client.ts), and [generated API specification](../../apps/desktop/src/generated/screenpipe/openapi.json). Read the [architecture guide](../module-and-runtime-architecture.md) and relevant ADRs before implementing boundary changes.

### First-Slice Acceptance Criteria

- Start the approved engine independently, connect Recount with credentials, and query captured history.
- Disconnect or quit Recount: the external engine remains alive.
- Reopen Recount and reconnect to the same instance and data.
- Missing server, invalid credentials, and incompatible protocol produce actionable states.
- Existing Recount-owned mode still cleans up its own child process.
- No claim of history access after server shutdown; no claim of general capture pause via an unsupported endpoint.

## Later Companion Work

Once external connection works, choose the actual standalone distribution: a Recount companion based on the approved snapshot, versus compatibility with an independently installed upstream Screenpipe app. They are different promises.

A Recount companion needs stable ownership of data and credentials, single-instance discovery, launch-at-login behavior, visible recording controls, permission recovery, updates, and uninstall semantics. Recount installation should provision the same artifact as the standalone installer. A versioned authenticated control contract can then expose pause/resume while keeping the query server alive. Full search/chat/timeline functionality remains optional product scope.

## Unknowns and Limits

- No application was installed or run; tray and lifecycle findings are source-level evidence.
- Compatibility with current upstream Screenpipe releases has not been tested and is not promised.
- The public GitHub API returned 404 for Recount's snapshot tree, so whether that private snapshot contains the upstream desktop application was not established. Its local build script explicitly builds the engine CLI. [Build script](../../apps/desktop/scripts/screenpipe/build.ts), [pinned revision configuration](../../apps/desktop/scripts/screenpipe/config.ts).
- Credential provisioning, stable instance discovery, and pause control need deliberate implementation; endpoint availability alone does not solve them.
- No later Screenpipe source, release, dependency, or `ee/` code was incorporated.
