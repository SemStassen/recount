# Domain

Runtime-agnostic schemas, policy, Commands, capability operations and repository ports ([architecture](../../docs/architecture.md)). Do not add the database, transport, Electron, provider SDKs or browser state.

The `index.ts` of each capability is its public interface. Its `ports.ts` holds the executor-facing contracts. Protocol spreads entity schemas into RPC responses, so an entity holds only fields that every reader of it may see. Keep server-only data in its table, as `workspaceId` is, or give it an entity with its own read permission, as [HourlyRate](src/billing/hourly-rate.ts) does. [Project](src/project/index.ts) is the reference capability. Its operations serve RPC and Linear imports. [Workspace](src/workspace/index.ts) shares update operations. The server owns creation. [Workspace Invitations](src/workspace-invitation/index.ts) share only entities and pure rules. [Connector](src/connector/index.ts) holds the browser-safe provider vocabulary and the link schemas. [Import](src/import/index.ts) holds the import plan.

[Runtime-server tests](../runtime-server/tests) test workflows with real adapters. Entity rules have tests next to their files. An invariant lives on the smallest value that can break it, never as a `.check` on the entity struct ([ADR-0014](../../docs/adr/0014-invariants-live-on-values.md)).
