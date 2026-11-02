# Task map

Use this table to find the code and guidance for a change. Search by capability first, then by technical layer.

| Task | Start in | Also read |
| --- | --- | --- |
| Setup, editor, local development | [Development](guides/development.md) | [Desktop](../apps/desktop/README.md#development-and-builds) |
| Deployment, previews, secrets, migrations | [Deployment](guides/deployment.md), [Alchemy stack](../alchemy.run.ts) | [Deployment package](../packages/deployment/README.md) |
| Naming, Effect, services, schemas, coding policy | [Code conventions](guides/code-conventions.md) | [Review standards](../AGENTS.md#review-standards) |
| Entities, policy, Commands, shared writes | [Domain](../packages/domain/README.md), [kernel](../packages/kernel/README.md) | [Architecture](architecture.md), [ADRs](adr/README.md) |
| SQL adapters, queries, external providers | [Server runtime](../packages/runtime-server/README.md) | [Server execution](architecture.md#server-execution) |
| Workspace creation, invitations, membership | [Workspace access](guides/workspace-access.md) |  |
| RPC contracts, authentication, request scope | [Protocol](../packages/protocol/README.md), [API](../apps/api/README.md) | [ADR-0004](adr/0004-command-applicability-and-schema-construction-vocabulary.md), [ADR-0005](adr/0005-request-scoped-workspace-execution.md), [ADR-0012](adr/0012-one-write-path-through-the-command-log.md) |
| Forms, queries, routes, UI composition | [App UI](../packages/app-ui/README.md), [UI primitives](../packages/ui/README.md) | [Frontend](guides/frontend.md), [StyleX](guides/stylex.md) |
| Calendar layout, gestures, time semantics | [Calendar](../packages/app-ui/src/features/time-tracking/calendar/README.md) | [Time zones](guides/time-zones.md) |
| Tables, constraints, migrations | [Database](../packages/db/README.md) | [Schema rules](../packages/db/src/schema/AGENTS.md) |
| Capture, history, tray, IPC, native lifetime | [Desktop](../apps/desktop/README.md) | [ADR-0007](adr/0007-separate-capture-intent-from-history-availability.md) |
| Browser host composition | [Web](../apps/web/README.md) | [App UI](../packages/app-ui/README.md) |
| Public landing page | [Landing](../apps/landing/README.md) |  |
| Screenpipe fork build and HTTP contract | [Native build](../apps/desktop/scripts/screenpipe/README.md) | [Licensing boundary](../AGENTS.md#screenpipe-licensing-constraint) |
| Fixtures, seeds, harnesses, test lifetime | [Test support](guides/testing.md) | [Testing scope](../AGENTS.md#testing-scope) |
| Lint rules | [Oxlint config](../tools/oxlint/config.ts), [Recount rules](../tools/oxlint/recount/rules) | `vp run @tools/oxlint#test` |

## Trace a capability

Each capability uses the same paths. For Time Tracking, these are the [domain operations](../packages/domain/src/time-tracking), [runtime adapters and queries](../packages/runtime-server/src/capabilities/time-tracking), [read contract](../packages/protocol/src/rpc/v1/time-tracking.ts), [read handlers](../apps/api/src/rpc/time-tracking.ts), [Command dispatch](../packages/runtime-server/src/sync/command-dispatcher.ts), [UI state](../packages/app-ui/src/atoms/time-tracking.ts), and [tables](../packages/db/src/schema/time-tracking.ts).
