# Typed Electron IPC in established desktop apps

Investigated 2026-09-16. Scope: Electron renderer-to-main IPC, not HTTP RPC, browser-extension messaging, or extension-host protocols. Source snapshots are pinned to commits; development-branch source is not necessarily the currently shipped release.

## Findings

The strongest small implementation to borrow from is GitHub Desktop: a shared map of channel signatures and thin wrappers around native Electron IPC. Rancher Desktop uses a similar approach. VS Code builds a substantially larger internal service-proxy system. Signal and Bitwarden provide further examples of typed preload facades, with weaker cross-process contract checking in the sampled paths. These inspected paths use application-owned adapters rather than a third-party typed-IPC framework. This is evidence for an established pattern, not an ecosystem-wide package adoption survey.

## GitHub Desktop

Snapshot: `e25aac9bbce8e4431d81e79c81cc61d5b83d7cf0`. This is an actively released desktop application: [release history](https://github.com/desktop/desktop/releases).

- [`ipc-shared.ts`](https://github.com/desktop/desktop/blob/e25aac9bbce8e4431d81e79c81cc61d5b83d7cf0/app/src/lib/ipc-shared.ts) defines `RequestChannels` and `RequestResponseChannels`: channel names mapped to function signatures.
- [`ipc-renderer.ts`](https://github.com/desktop/desktop/blob/e25aac9bbce8e4431d81e79c81cc61d5b83d7cf0/app/src/lib/ipc-renderer.ts) restricts `invoke` to those keys, derives arguments with `Parameters`, and derives the reply with `ReturnType`. The implementation adapts Electron with `as any`.
- [`ipc-main.ts`](https://github.com/desktop/desktop/blob/e25aac9bbce8e4431d81e79c81cc61d5b83d7cf0/app/src/main-process/ipc-main.ts) applies the same map to handler parameters and return types. It also checks whether the sender is trusted. Its generic wrapper does not decode payloads against a runtime schema.

This checks both authored sides against one contract. It does not make Electron's transport intrinsically typed. The useful precedent is a small, localized transport assertion behind a checked contract, rather than casts throughout feature code. Sender checks and payload validation are separate concerns.

## Rancher Desktop

Snapshot: `45c854e10f67764ed137965d98007b3224edcb1e`. [Desktop releases](https://github.com/rancher-sandbox/rancher-desktop/releases).

[`electron-ipc.d.ts`](https://github.com/rancher-sandbox/rancher-desktop/blob/45c854e10f67764ed137965d98007b3224edcb1e/pkg/rancher-desktop/typings/electron-ipc.d.ts) defines separate maps for main events, main invocations, and renderer events. [`ipcRenderer.ts`](https://github.com/rancher-sandbox/rancher-desktop/blob/45c854e10f67764ed137965d98007b3224edcb1e/pkg/rancher-desktop/utils/ipcRenderer.ts) exposes a narrower typed interface over Electron. Its invocation signatures derive channel-specific parameters and replies. [`ipcMain.ts`](https://github.com/rancher-sandbox/rancher-desktop/blob/45c854e10f67764ed137965d98007b3224edcb1e/pkg/rancher-desktop/main/ipcMain.ts) constrains handlers with the same map and wraps registration to add logging.

Again, the transport implementation contains broad types while the public interface is specific. These wrappers do not provide schema-based payload validation. The renderer file also documents historical limitations around JavaScript Vue consumers; typed interfaces only help callers that participate in type checking. Borrow the shared-contract approach, not every legacy IPC choice.

## Visual Studio Code

Snapshot: `f80869ac3889f66f437dcbc430b83755ff7d0807`. [Desktop release history](https://github.com/microsoft/vscode/releases).

The Electron-specific [`Client`](https://github.com/microsoft/vscode/blob/f80869ac3889f66f437dcbc430b83755ff7d0807/src/vs/base/parts/ipc/electron-browser/ipc.electron.ts) explicitly builds its internal IPC protocol on Electron IPC supplied through preload globals. [`registerMainProcessRemoteService`](https://github.com/microsoft/vscode/blob/f80869ac3889f66f437dcbc430b83755ff7d0807/src/vs/platform/ipc/electron-browser/services.ts) connects typed service identifiers to channels, using either a channel client or a generated service proxy.

The internal [`IChannel` and `ProxyChannel`](https://github.com/microsoft/vscode/blob/f80869ac3889f66f437dcbc430b83755ff7d0807/src/vs/base/parts/ipc/common/ipc.ts) implementation is dynamically dispatched: `call<T>` takes a string command and broadly typed arguments, while `toService<T>` returns a JavaScript proxy asserted as `T`. Serialization and object revival are not schema validation.

VS Code demonstrates that typed application services can sit above an untyped transport. Its cancellation, event, serialization, service-registration, and proxy infrastructure serves a much larger system; recreating it would add unnecessary complexity to Recount's small native API.

## Signal Desktop

Pinned commit `6aea489bd04f31f6070538ffdbcea9fcf492479d`. [Desktop release v8.27.0](https://github.com/signalapp/Signal-Desktop/releases/tag/v8.27.0).

- Defines its own `IPCType` interface of application operations: e.g. `getAutoLaunch(): Promise<boolean | undefined>` and `setAutoLaunch(value: boolean): Promise<void>`. Global `window.IPC` uses that interface. [Contract](https://github.com/signalapp/Signal-Desktop/blob/6aea489bd04f31f6070538ffdbcea9fcf492479d/ts/window.d.ts#L31-L95).
- Preload constructs `const IPC: IPCType`, maps those methods directly to native Electron `ipc.send` / `ipc.invoke`, then assigns `window.IPC = IPC`. This is an internal typed facade, with literal channels in the implementation; the sampled path does not use an external typed-IPC library. [Implementation](https://github.com/signalapp/Signal-Desktop/blob/6aea489bd04f31f6070538ffdbcea9fcf492479d/ts/windows/main/phase1-ipc.preload.ts#L92-L192).
- Main separately registers raw `ipc.handle('get-auto-launch', ...)` / `ipc.handle('set-auto-launch', ...)`. Setter coerces its value with `Boolean(value)`; these handlers are not statically connected to `IPCType` by a shared channel map. Thus callers are typed, but this example does **not** establish end-to-end compiler checking of channel names, received arguments and actual reply values. [Main handlers](https://github.com/signalapp/Signal-Desktop/blob/6aea489bd04f31f6070538ffdbcea9fcf492479d/app/main.main.ts#L3217-L3263).
- Runtime checks vary by operation. The preload validates `show-group-via-link`'s value and `show-conversation-via-signal.me`'s kind/value with `strictAssert(typeof ... === 'string', ...)`. These are hand-authored checks, separate from IPCType. [Incoming events](https://github.com/signalapp/Signal-Desktop/blob/6aea489bd04f31f6070538ffdbcea9fcf492479d/ts/windows/main/phase1-ipc.preload.ts#L374-L432).

## Bitwarden Desktop

Pinned commit `a75e8e2175f094e020db2835870da58bad7c9e20`. [Desktop release v2026.8.0](https://github.com/bitwarden/clients/releases/tag/desktop-v2026.8.0).

- Composes feature-owned `auth`, `autofill`, `platform`, `keyManagement`, `tools` objects and exposes the composed object using `contextBridge.exposeInMainWorld('ipc', ipc)`. The renderer gets its type directly from implementation: `declare const ipc: typeof import('./preload').ipc`. This avoids duplicating the renderer API interface. [Preload composition](https://github.com/bitwarden/clients/blob/a75e8e2175f094e020db2835870da58bad7c9e20/apps/desktop/src/preload.ts#L18-L28), [global type](https://github.com/bitwarden/clients/blob/a75e8e2175f094e020db2835870da58bad7c9e20/apps/desktop/src/global.d.ts#L1-L2).
- The platform preload uses raw Electron `ipcRenderer` behind named wrappers with parameter and Promise return annotations. Examples: `clipboard.read(): Promise<string>`, passwords `get(key, keySuffix): Promise<string>`, and storage `get<T>(key): Promise<T>`. This is local typed facade code, not an external typed-IPC package. [Platform preload](https://github.com/bitwarden/clients/blob/a75e8e2175f094e020db2835870da58bad7c9e20/apps/desktop/src/platform/preload.ts#L38-L64).
- The matching clipboard main code independently registers literal channels with raw `ipcMain.handle`; `message: ClipboardWriteMessage` annotates the write callback while the read callback uses `any`. The sampled write handler directly reads `message.text` / `message.password`, without decoding the IPC payload. Thus its type annotation is not runtime validation, nor a compiler-enforced correspondence with the preload invocation. [Main clipboard handlers](https://github.com/bitwarden/clients/blob/a75e8e2175f094e020db2835870da58bad7c9e20/apps/desktop/src/platform/main/clipboard.main.ts#L23-L30).

## Implications for Recount

Prefer the GitHub Desktop pattern for the current scope: one shared contract, typed invocation and handler registration, and a narrow preload API. Recount's current `Parameters`/`ReturnType` preload wrapper already follows this approach. Keep Effect RPC responsible for the application RPC it already owns.

A single documented assertion at Electron's boundary is compatible with strong typing of callers and handlers. It is not evidence that every IPC call needs a lint suppression. Conversely, annotating a preload method's return type alone does not prove the corresponding main handler satisfies it: both sides must reference the shared contract.

Compile-time contract checking and runtime decoding solve different problems. This survey does not justify removing Recount's existing boundary decoding, nor does it require introducing a new validation framework. It supports keeping any unavoidable transport adaptation local and small.

No application code was changed for this investigation.
