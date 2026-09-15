# Electron IPC and Sidecars

## Question

What can Recount learn from other Electron applications about keeping IPC and sidecar integration simple?

Researched September 11, 2026. This is a source review, not a runtime test of the applications. Application links below use the inspected commit snapshots. Recommendations are our interpretation, not claims that these projects endorse Recount's design.

## Findings

The useful separation is between **calling an operation** and **owning a process**. A renderer can have two ordinary asynchronous methods while the main process handles readiness, shutdown, and unexpected exits. More elaborate IPC does not remove those lifecycle responsibilities.

| Application | IPC pattern inspected | Process pattern inspected | Most useful lesson |
| --- | --- | --- | --- |
| Rancher Desktop | Typed channel maps; commands, queries, and pushed state/progress | Persistent native helper supervision; larger VM/backend lifecycle | Main owns actual state and restart policy |
| LosslessCut | Typed method proxy, alongside legacy remote calls | Native FFmpeg/FFprobe children launched for operations | Keep handles, cancellation, and output parsing behind the API |
| VS Code | Service channels separating promise calls from events | Long-lived Electron utility process | Process creation and application readiness are different |

These are different workloads: FFmpeg export is a finite job; Screenpipe is a native executable expected to remain running while enabled; VS Code's shared process executes JavaScript through Electron's Node runtime. They should not share an abstraction merely because each uses another process. Sources and qualifications follow.

## Rancher Desktop: Typed IPC, Separate Process Ownership

The renderer wrapper is only a typed interface over Electron's existing implementation. Channel names determine argument and result types through shared `IpcMainEvents`, `IpcMainInvokeEvents`, and `IpcRendererEvents` maps. This is compile-time assistance; the wrapper itself does not decode runtime payloads. Its main-process proxy adds typed registration and logging. [Renderer wrapper](https://github.com/rancher-sandbox/rancher-desktop/blob/bb90c73ffec8b96d0779cea69c2661dd14303af4/pkg/rancher-desktop/utils/ipcRenderer.ts), [channel definitions](https://github.com/rancher-sandbox/rancher-desktop/blob/bb90c73ffec8b96d0779cea69c2661dd14303af4/pkg/rancher-desktop/typings/electron-ipc.d.ts), [main proxy](https://github.com/rancher-sandbox/rancher-desktop/blob/bb90c73ffec8b96d0779cea69c2661dd14303af4/pkg/rancher-desktop/main/ipcMain.ts).

The backend emits state and progress; main forwards these to the renderer. The state notification deliberately waits for an associated service, Steve, before enabling the dashboard. On application quit, main awaits backend and integration shutdown. That is real orchestration outside UI state. The inspected implementation also contains synchronous IPC; use it as evidence of ownership and notification patterns, not as a preload/security template. [State forwarding and shutdown](https://github.com/rancher-sandbox/rancher-desktop/blob/bb90c73ffec8b96d0779cea69c2661dd14303af4/background.ts#L1328-L1365), [quit handling](https://github.com/rancher-sandbox/rancher-desktop/blob/bb90c73ffec8b96d0779cea69c2661dd14303af4/background.ts#L644-L670).

Its small `BackgroundProcess` helper keeps a requested-running flag separate from the child handle. After an exit, it schedules a restart after one second only if the process should still run; `stop()` clears that intent and the timer before destroying the child. It checks child identity so an old process's exit cannot trigger management of its replacement. Windows integrations use it for native `wsl-helper docker-proxy serve` processes, including helpers started through WSL. This helper checks process liveness, not service readiness, and uses a fixed restart delay rather than a retry budget. [Supervisor](https://github.com/rancher-sandbox/rancher-desktop/blob/bb90c73ffec8b96d0779cea69c2661dd14303af4/pkg/rancher-desktop/utils/backgroundProcess.ts), [concrete use](https://github.com/rancher-sandbox/rancher-desktop/blob/bb90c73ffec8b96d0779cea69c2661dd14303af4/pkg/rancher-desktop/integrations/windowsIntegrationManager.ts#L127-L145).

**For Recount:** borrow the distinction between requested state and actual state if automatic recovery becomes a requirement. Do not introduce a supervisor or automatic restart just to simplify an atom. Restarting a recording process is a product decision.

## LosslessCut: A Native Executable as a Job

`runFfmpegProcess` lives in main. It resolves the executable, starts it with Execa, creates an AbortController, tracks the running process, and removes it in `finally`. A separate operation aborts tracked jobs. Progress is parsed from stderr; FFprobe calls have an execution timeout. Completion or failure comes from awaiting the process. This is principally an operation-scoped lifecycle, not a health-checked persistent server. [Process runner, progress, cancellation, and timeout](https://github.com/mifi/lossless-cut/blob/aa498c38ec3dd3fd26b98d44aa86b27bbcbce333/src/main/ffmpeg.ts#L85-L207).

LosslessCut has a compact proxy forwarding method names and arguments through one `ipcRenderer.invoke` channel. The API type is derived from main's method object. However, the inspected revision is a migration: FFmpeg is still exposed through `remoteApiLegacy` using `@electron/remote`, and preload explicitly postpones `contextBridge`. It would be inaccurate to describe FFmpeg as already using the new invoke proxy. [Preload](https://github.com/mifi/lossless-cut/blob/aa498c38ec3dd3fd26b98d44aa86b27bbcbce333/src/preload/index.ts), [new and legacy APIs](https://github.com/mifi/lossless-cut/blob/aa498c38ec3dd3fd26b98d44aa86b27bbcbce333/src/main/index.ts#L461-L501).

**For Recount:** keep process handles and termination in the owner, and expose only useful operations/results. Do not copy the legacy bridge. A UI request being interrupted or a component unmounting should not implicitly mean “stop recording”; sidecar lifetime and consumer lifetime are separate decisions.

## VS Code: Services Behind Calls and Events

VS Code's channel abstraction has two operations: `call`, returning a promise, and `listen`, returning an event. `ProxyChannel` can translate service methods and events into this transport. This is useful for a large application with many services, but the underlying channel interface itself uses strings and `any`; typed service proxies are not equivalent to runtime schema validation. [Channel interfaces](https://github.com/microsoft/vscode/blob/60ac69b364809ee6976d6dc3ed74cc7628f637da/src/vs/base/parts/ipc/common/ipc.ts#L18-L38), [service proxies](https://github.com/microsoft/vscode/blob/60ac69b364809ee6976d6dc3ed74cc7628f637da/src/vs/base/parts/ipc/common/ipc.ts#L1120-L1265).

The shared-process owner lazily starts an Electron utility process when a window first requests a connection. It distinguishes IPC readiness from overall service initialization and only hands a renderer its connection after overall readiness. If that renderer has closed meanwhile, it closes the port. Application shutdown sends an explicit exit message. [Shared-process lifecycle](https://github.com/microsoft/vscode/blob/60ac69b364809ee6976d6dc3ed74cc7628f637da/src/vs/platform/sharedProcess/electron-main/sharedProcess.ts#L62-L145).

The utility-process wrapper exposes spawn and exit events, handles child-process failures, and offers a bounded wait for exit followed by a kill. That last operation is a provided mechanism, not evidence that every VS Code process uses the same shutdown policy. This is an Electron-managed JavaScript/Node child; `utilityProcess.fork` takes a module path, so it does not directly replace spawning Recount's native Screenpipe executable. [Utility process implementation](https://github.com/microsoft/vscode/blob/60ac69b364809ee6976d6dc3ed74cc7628f637da/src/vs/platform/utilityProcess/electron-main/utilityProcess.ts#L310-L460), [Electron utilityProcess API](https://www.electronjs.org/docs/latest/api/utility-process).

**For Recount:** borrow “spawned does not mean ready” and explicit shutdown ownership. A generic service/channel framework is unlikely to pay for itself for two operations.

## Recommendation for Recount

Keep the current shape: component → atoms → browser-safe capability → desktop IPC adapter → main controller → native process. Electron's documented baseline is already small: named preload functions backed by `invoke`/`handle`. Thrown handler errors do not preserve arbitrary error properties, so an explicit serializable result/error contract remains useful for recovery-specific errors. [Electron IPC tutorial](https://www.electronjs.org/docs/latest/tutorial/ipc).

Recount already places serialized enable/disable operations and exit cleanup in the [main controller](../../apps/desktop/src/screen-observation/controller.ts). Its [process layer](../../apps/desktop/src/screen-observation/screenpipe/process.ts) waits for readiness, races startup against child exit, and bounds startup time. Those responsibilities should remain there.

Keep [the atoms](../../packages/interface/src/atoms/screen-observation-atoms.ts) focused on observed status and action progress/error. The host supplies the adapter once; consumers should not wire IPC. There is no need for an extra merged `result` or a new IPC framework.

The current five-second refresh reads controller status, not Screenpipe's health endpoint. Pushed state events could make unexpected exits visible immediately, following Rancher Desktop's pattern, but add subscription cleanup and initial-snapshot ordering concerns. Keep polling unless that latency matters. If adding events, keep the snapshot and subscription behind the capability rather than spreading event handling through components.

Do not change the pinned Screenpipe revision as part of this work. No application code was modified for this research note.
