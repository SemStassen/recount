# Shared domain

`@recount/domain` owns runtime-agnostic domain schemas, policy, Commands, authoritative capability operations, and command-side repository ports. Read the [architecture guide](../../docs/architecture.md) before changing their placement or dependencies.

Database, transport, Electron, provider SDKs, browser state, and concrete adapters stay outside this package. [Runtime-server](../runtime-server/README.md) supplies adapters and server-only behavior; [protocol](../protocol/README.md) owns wire contracts. [ADR-0003](../../docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md) preserves the future executor seam.

## Entry points and examples

Each capability's `index.ts` is its consumer interface. Where provided, `ports.ts` exposes executor-supplied contracts and row codecs. Operations are exported from the consumer interface; dependency wiring belongs in execution roots. The [package manifest](./package.json) defines the supported subpaths. Cross-capability imports use public entry points; internal imports remain relative.

- [Project](./src/project/index.ts), [Client](./src/client/index.ts), [Activity](./src/activity/index.ts), and [Time-tracking](./src/time-tracking/index.ts) expose public operations accepting canonical domain arguments rather than Commands under [ADR-0008](../../docs/adr/0008-authoritative-capability-operations.md). Project's create/update/delete interface also serves integration imports. Client-assignment checks use Client's public lookup port; capability dependencies remain acyclic.
- [Project ports](./src/project/ports.ts) demonstrates the runtime assembly surface.
- [Workspace](./src/workspace/index.ts) shares update Commands, policy, and operations; [Workspace ports](./src/workspace/ports.ts) exposes its repository port. Session-authorized Workspace creation remains server-owned.
- [Workspace Invitations](./src/workspace-invitation/index.ts) shares entities and pure rules only. Commands, email delivery, and membership-granting workflows remain server-owned.
- [Integrations](./src/integrations/index.ts) exposes browser-safe provider and Project relationship schemas. Runtime queries and frontend decoders compose enriched Project read models from these schemas; provider IO and relationship persistence remain server-owned.

## Verification

[Runtime integration tests](../runtime-server/tests) exercise shared workflows with concrete adapters, including [Client/Project assignment](../runtime-server/tests/client/archive-and-assignment.test.ts). This package currently has no separate test command. Run relevant runtime tests and `vp check`; full verification is `vp run ready`. Keep isolated tests beside the file and multi-file tests beside `src` under `tests`, following root instructions.
