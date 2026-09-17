# Typed Electron IPC and RPC

## Question

Which library should a greenfield Electron application use for typed calls, and what would fit Recount?

Researched September 16, 2026, using project documentation and source. This is a source review, not an installation or runtime compatibility test. Versions below describe the inspected sources; cached pages and a failed direct registry lookup limit release-date certainty. Recommendations are our assessment, not Electron endorsements.

## Recommendation

For a greenfield application that wants a full RPC layer, **shortlist oRPC's stable v1 line**. It documents Electron transport itself, supports schema-based contracts, and avoids depending on a separate Electron-to-RPC integration project. For a few typed native operations, **consider `@electron-toolkit/typed-ipc`**, understanding that it supplies channel typing rather than a complete RPC framework. For an application already using tRPC, **evaluate `electron-trpc` against the exact tRPC version**. These choices solve different-sized problems. [oRPC Electron adapter](https://v1.orpc.dev/docs/adapters/electron), [typed-ipc package](https://www.npmjs.com/package/%40electron-toolkit/typed-ipc?activeTab=readme), [electron-trpc](https://github.com/jsonnull/electron-trpc).

Electron's own IPC tutorial demonstrates `invoke`/`handle` and named preload methods; it does not select an RPC library. Its security guidance requires validating IPC senders. Types, runtime payload decoding, and authorization are separate concerns. A typed call signature cannot establish that a message came from an authorized renderer. [Electron IPC](https://www.electronjs.org/docs/latest/tutorial/ipc), [Electron security](https://www.electronjs.org/docs/latest/tutorial/security#17-validate-the-sender-of-all-ipc-messages).

## Options

| Option | What is defined once | Runtime validation | Best fit |
| --- | --- | --- | --- |
| oRPC | Router or explicit contract, with inferred client | Supplied input/output schemas | Greenfield full RPC |
| `@electron-toolkit/typed-ipc` | Shared channel/event map | Application responsibility | Small Electron-style IPC surface |
| `electron-trpc` | tRPC router and inferred client | tRPC validators when supplied | Existing tRPC stack |
| `@egoist/tipc` | Procedure implementation and inferred client | Generic input annotation is type-only | Lightweight inferred calls, with caveats |
| Effect RPC | Schema-defined RPC group | Effect Schema codecs | Effect applications willing to own an Electron transport |

The following source notes qualify this comparison.

### oRPC: strongest full-RPC candidate to evaluate

The stable documentation shows a renderer-created `MessageChannel`, a small preload forwarder, and a main-process `RPCHandler` using the Message Port adapter. The router client is inferred, and procedure input/output schemas perform validation. This replaces handwritten per-channel registration and client typing. [Stable Electron adapter](https://v1.orpc.dev/docs/adapters/electron), [procedures](https://v1.orpc.dev/docs/procedure), [Message Port adapter](https://v1.orpc.dev/docs/adapters/message-port).

The inspected releases page lists v1.15.1 as stable and v2 prereleases separately. Follow version-matched documentation: the main documentation now covers v2, while v1 has its own site. The native Effect integration currently documents `@orpc/experimental-effect@beta` with `effect@beta`; it is not a stable dependency recommendation. Using Effect schemas through Standard Schema is a separate capability from executing Effect handlers natively. Effect v4 documents `Schema.toStandardSchemaV1`. [Releases](https://github.com/middleapi/orpc/releases), [Effect integration](https://orpc.dev/docs/integrations/effect), [Effect Standard Schema support](https://effect.website/docs/v4/schema/standard-schema).

This introduces an RPC framework (`@orpc/server` and `@orpc/client`) and a connection bootstrap, rather than only a typing utility. Keep context isolation and sandboxing, validate the sender before granting a port, and own port cleanup/reconnection across navigation. The adapter example is transport wiring, not a complete authorization or window-lifecycle implementation. For Recount, streams, cancellation, typed errors, and renderer reload behavior should be exercised in a small proof before adoption. [Electron adapter](https://v1.orpc.dev/docs/adapters/electron), [Electron MessagePorts](https://www.electronjs.org/docs/latest/tutorial/message-ports).

### Electron Toolkit: small typed channel wrapper

The package types listener arguments, handler arguments/results, and main-to-renderer events using shared maps. It preserves familiar Electron operations. The package page reports version 1.0.2 and zero direct dependencies; the documented setup also installs `@electron-toolkit/preload`. This is community tooling, despite the Electron-oriented package name. [Package and setup](https://www.npmjs.com/package/%40electron-toolkit/typed-ipc?activeTab=readme).

The renderer implementation calls `window.electron.ipcRenderer`; it does not merely add type declarations to an arbitrary existing bridge. Event registration returns unsubscribe functions. It forwards values without schema decoding. Adoption in Recount therefore includes a bridge-shape decision, and preserving our narrow capability API still matters. A generic renderer-accessible invocation bridge should not become unrestricted access to unrelated privileged channels. [Renderer implementation](https://raw.githubusercontent.com/alex8088/electron-toolkit/master/packages/typed-ipc/src/renderer.ts), [Electron IPC tutorial](https://www.electronjs.org/docs/latest/tutorial/ipc).

### electron-trpc: useful when tRPC is already the choice

The adapter supports queries, mutations, and subscriptions and requires context isolation. Its preload exposes a fixed transport channel. Main-side subscription cleanup handles hard navigation and destroyed windows. The `windows` collection is used for cleanup; the inspected global listener forwards incoming requests without checking membership, so it should not be mistaken for sender authorization. [README](https://github.com/jsonnull/electron-trpc), [preload](https://raw.githubusercontent.com/jsonnull/electron-trpc/main/packages/electron-trpc/src/main/exposeElectronTRPC.ts), [handler](https://raw.githubusercontent.com/jsonnull/electron-trpc/main/packages/electron-trpc/src/main/createIPCHandler.ts).

The inspected package/release is 0.7.1; a separate 1.0.0 alpha exists. Its development dependencies use tRPC 10.45.2, while peer ranges say `>10.0.0`. That broad peer range is not evidence of tested compatibility with every newer major. It adds tRPC client/server peers plus `debug`; validation comes from supplied tRPC validators. [Package manifest](https://raw.githubusercontent.com/jsonnull/electron-trpc/main/packages/electron-trpc/package.json), [releases](https://github.com/jsonnull/electron-trpc/releases), [tRPC validators](https://trpc.io/docs/server/validators).

### TIPC and other candidates

`@egoist/tipc` offers appealing procedure inference, nested routers, optional React Query integration, and main-to-renderer events/calls. However, `.input<T>()` is compile-time annotation: the main handler forwards the payload directly to the action. The reverse-call implementation installs a one-time response listener without a timeout or renderer-destruction cleanup in that function. [README](https://github.com/egoist/tipc), [main implementation](https://raw.githubusercontent.com/egoist/tipc/main/tipc/src/main.ts).

Its inspected manifest says 0.4.0 and has no implemented test script; the retrieved commit history ends in October 2024. These are reasons to inspect current support before committing, not proof that the project is abandoned. [Manifest](https://raw.githubusercontent.com/egoist/tipc/main/tipc/package.json), [history](https://github.com/egoist/tipc/commits/main/).

`interprocess` has typed bidirectional calls, but its documented setup explicitly requires `sandbox: false`; it is not my default greenfield recommendation. No authoritative source for an `@egoist/effect-ipc` package was established in this research, so it is excluded. [Interprocess documentation](https://github.com/daltonmenezes/interprocess).

## What this means for Recount

Recount already has schema-based [tracker RPC contracts](../../apps/desktop/src/connection/protocol.ts), an [Effect RPC HTTP client](../../apps/desktop/src/connection/client.ts), and an Electron [IPC registration boundary](../../apps/desktop/src/app/ipc.ts). Adding oRPC or tRPC only for renderer-to-main calls would introduce a second RPC contract/runtime system. This is a fit consideration, not a reason to reject libraries for greenfield projects generally.

The installed Effect RPC client/server expose transport `Protocol` interfaces and HTTP/socket/worker adapters. An Electron adapter is therefore feasible in principle, but no drop-in Electron adapter was verified. Owning that transport means implementing connection lifetime, message routing, cancellation, and cleanup rather than eliminating complexity. [Effect RPC source](https://github.com/Effect-TS/effect/tree/main/packages/effect/src/unstable/rpc).

For Recount's current scope, retain the narrow typed bridge unless a short oRPC or Effect-transport proof materially reduces the overall contract and lifecycle code. For a fresh application with a substantial RPC surface and no existing Effect RPC commitment, evaluate stable oRPC first. No application code or dependencies were changed for this research.
