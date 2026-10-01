# Documentation and task map

Start with the row matching the change. Package READMEs explain ownership and entry points; manifests define available commands. [CONTEXT.md](../CONTEXT.md) is the product glossary. The [architecture guide](module-and-runtime-architecture.md) defines current execution and preserves the deferred client/server seam.

## Find a change

| Task | Start here | Related guidance and verification |
| --- | --- | --- |
| Start local development across backend, web, and desktop | [Root development commands](../README.md#development), [root manifest](../package.json), [desktop prerequisites](../apps/desktop/README.md#development-and-builds) | `vp run dev` starts backend and web; `vp run dev:all` also starts desktop and its tracker |
| Domain entities, policy, Commands, or command ports | [Capability modules](../packages/modules/README.md) | [Architecture](module-and-runtime-architecture.md), [active decisions](adr/README.md); behavioral integration tests in [runtime-server/tests](../packages/runtime-server/tests) |
| Database adapters, runtime queries, or provider execution | [Server runtime](../packages/runtime-server/README.md) | [Workspace execution](../packages/runtime-server/src/workspace-execution-layer.ts), [runtime tests](../packages/runtime-server/tests) |
| Wire payloads, errors, or authentication/Workspace execution | [Protocol](../packages/protocol/README.md), [backend](../apps/backend/README.md) | [RPC tests](../apps/backend/tests/rpc), ADR-0004 and ADR-0005 |
| Forms, query state, route loading, or feature UI | [Shared interface](../packages/interface/README.md) | [Frontend guide](frontend.md), [StyleX](stylex.md), [interface tests](../packages/interface/tests) |
| Calendar layout, time fields, or time-zone behavior | [Calendar feature](../packages/interface/src/features/calendar) | [Time zones](time-zones.md), [calendar tests](../packages/interface/tests/calendar) |
| Reusable UI primitives or visual tokens | [UI package](../packages/ui/README.md) | [Frontend composition](frontend.md#composition-and-styling), [StyleX](stylex.md) |
| Persisted schema or migrations | [Database package](../packages/db/README.md) | Read [schema instructions](../packages/db/src/schema/AGENTS.md); inspect generated migrations rather than editing them |
| IDs, actors, primitives, or generic transaction contracts | [Kernel](../packages/kernel/README.md) | [Architecture](module-and-runtime-architecture.md); isolated tests beside their implementation |
| Desktop capture, history, tray, IPC, or process lifetime | [Desktop](../apps/desktop/README.md), [role launcher](../apps/desktop/src/main.ts), [desktop process control](../apps/desktop/src/shared/desktop-process.ts), [window owner](../apps/desktop/src/desktop/main/main-window.ts), [shared screen-observation contracts](../apps/desktop/src/shared/contracts.ts), [renderer IPC operations](../apps/desktop/src/desktop/bridge/screen-observation-ipc.ts), [tracker RPC contracts](../apps/desktop/src/shared/tracker-connection/rpc-contract.ts), [shutdown response lifetime](../apps/desktop/src/tracker/rpc/shutdown.ts) | [ADR-0007](adr/0007-separate-capture-intent-from-history-availability.md), focused tests beside their source and [integration tests](../apps/desktop/tests) |
| Screenpipe build or generated API types | [Pinned build pipeline](../apps/desktop/scripts/screenpipe/README.md) | Root [licensing constraint](../AGENTS.md#screenpipe-licensing-constraint); [pause/history source findings](research/screenpipe-pause-and-history.md) |
| Browser composition or host capabilities | [Web app](../apps/web/README.md), [interface platform](../packages/interface/src/platform) | Shared interface stays browser-safe; desktop supplies its native adapter |
| Experimental synchronization | [Electric Sync instructions](../apps/electric-sync/AGENTS.md) | Publication changes and a client command runtime remain deferred |
| Product discovery or external evidence | [Research index](research/README.md) | Dated proposals and evidence, not accepted implementation policy |
| Documentation itself | [Maintenance rules](documentation.md) | Check local links with `vp run docs:check` |
| AST lint rules | [Configuration](../sgconfig.yml), [rules](../tools/ast-grep/rules), [rule tests](../tools/ast-grep/rule-tests) | `vp run lint:ast-grep` tests and scans all configured rules; included in `vp run ready` |

## Trace a capability across runtimes

Search by capability name before by technical layer. For time-tracking:

| Responsibility | Location |
| --- | --- |
| Entities, policy, commands, shared workflow, and repository port | [modules/src/time-tracking](../packages/modules/src/time-tracking) |
| SQL adapter and caller-facing reads | [runtime-server/src/modules/time-tracking](../packages/runtime-server/src/modules/time-tracking) |
| Versioned browser-safe contract | [protocol/src/rpc/v1/time-tracking.ts](../packages/protocol/src/rpc/v1/time-tracking.ts) |
| Transport mapping and authoritative execution | [backend/src/rpc/time-tracking.ts](../apps/backend/src/rpc/time-tracking.ts) |
| Query/mutation state and form composition | [interface atoms](../packages/interface/src/atoms/time-tracking.ts), [feature](../packages/interface/src/features/time-tracking) |
| Persistence constraints | [database schema](../packages/db/src/schema/time-tracking.ts) |

`time-tracking` is the capability; current entity and file names use `TimeEntry` / `time-entry`. Use the glossary for meaning and existing symbols for search. The future client executor belongs at the command/port seam, not in browser RPC wrappers or query atoms.
