# Documentation

Choose the task below. [Product vocabulary](../CONTEXT.md) defines terms; [architecture](architecture.md) defines ownership and execution; [ADRs](adr/README.md) explain accepted decisions. Package READMEs provide local entry points, and manifests own command/export lists.

## Find a change

| Task | Owner and entry points | Read for this task |
| --- | --- | --- |
| Setup, editor, or local development | [Development setup](guides/development.md), [desktop prerequisites](../apps/desktop/README.md#development-and-builds) | Bun and `vp`, patched compiler, environment-specific presets |
| Deployment | [Deployment setup](guides/deployment.md), [Alchemy stack](../alchemy.run.ts) | Production bootstrap, pull request previews, credentials, migration ordering, and health checks |
| Entities, policy, Commands, or shared writes | [Capability modules](../packages/domain/README.md), [kernel](../packages/kernel/README.md) | [Architecture](architecture.md), [relevant ADR](adr/README.md) |
| SQL adapters, read models, or external providers | [Server runtime](../packages/runtime-server/README.md) | [Architecture execution](architecture.md#server-execution), [Project import behavior](../packages/runtime-server/README.md#project-imports) |
| Workspace creation, invitations, or membership | [Workspace access workflows](guides/workspace-access.md), [invitation runtime](../packages/runtime-server/src/capabilities/workspace-invitation/index.ts) | Authority, admission, atomicity, and delivery limits |
| RPC contracts, authentication, or request scope | [Protocol](../packages/protocol/README.md), [API](../apps/api/README.md) | [Commands](architecture.md#commands), [request scope](architecture.md#server-execution) |
| Forms, queries, routes, or UI composition | [Shared interface](../packages/app-ui/README.md), [UI primitives](../packages/ui/README.md) | [Frontend](guides/frontend.md), [StyleX](guides/stylex.md) |
| Calendar layout or time semantics | [Calendar reference](../packages/app-ui/src/features/time-tracking/calendar/README.md) | [Time zones](guides/time-zones.md) |
| Tables, constraints, or migrations | [Database](../packages/db/README.md) | [Schema instructions](../packages/db/src/schema/AGENTS.md) |
| Capture, history, tray, IPC, or native lifetime | [Desktop](../apps/desktop/README.md), [web host](../apps/web/README.md) | [Local ownership decision](adr/0007-separate-capture-intent-from-history-availability.md) |
| Screenpipe build, HTTP contract, or fork cleanup | [Local fork build pipeline](../apps/desktop/scripts/screenpipe/README.md) | [Licensing boundary](../AGENTS.md#screenpipe-licensing-constraint), [history findings](research/screenpipe-pause-and-history.md), [desktop cleanup review](research/screenpipe-desktop-cleanup-2026-10.md) |
| Fixtures, substitutes, harnesses, or test lifetime | [Test support](guides/testing.md) | [Testing scope](../AGENTS.md#testing-scope), relevant existing package suite |
| Lint rules | [Configuration](../tools/oxlint/config.ts), [Recount rules](../tools/oxlint/recount/rules), [rule cases](../tools/oxlint/recount/tests) | `vp check`, `vp run @tools/oxlint#test` |
| Product discovery or reference evidence | [Research](research/README.md) | Dated findings and unresolved proposals |
| Documentation | [Maintenance rules](documentation.md) | `vp run docs:check` verifies local file destinations |

## Trace a capability

Search by capability before technical layer. For Time Tracking, follow [domain operations](../packages/domain/src/time-tracking), [runtime adapters and queries](../packages/runtime-server/src/capabilities/time-tracking), [wire contract](../packages/protocol/src/rpc/v1/time-tracking.ts), [API execution](../apps/api/src/rpc/time-tracking.ts), [UI state](../packages/app-ui/src/atoms/time-tracking.ts), and [persistence](../packages/db/src/schema/time-tracking.ts).

Use `TimeEntry` / `time-entry` to navigate current entity symbols. `TimeTracking` / `time-tracking` names the capability; any persisted-record naming migration stays explicit.
