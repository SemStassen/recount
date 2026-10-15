# Authoritative server runtime

Consumer `index.ts` entry points expose Commands, operations, and queries; `adapters.ts` entry points expose concrete dependencies and SQL Layers for runtime assembly.

`@recount/runtime-server` supplies concrete server adapters and execution: database repositories, caller-facing queries, server-only operations, external providers, authentication, and runtime composition. It implements the contracts of [capability modules](../domain/README.md); database/provider behavior stays here so those modules remain agnostic to a future client executor.

Authentication lives under `src/auth`; the API application owns its HTTP routes and middleware. Execution roots live under `src/execution`, and server capabilities live under `src/capabilities`.

## Start here

- [UserExecutionLayer](./src/execution/user-execution-layer.ts) assembles authenticated-user services without requiring Workspace membership.
- [WorkspaceExecutionLayer](./src/execution/workspace-execution-layer.ts) extends the user graph with Workspace-scoped services and keeps repository implementations private.
- [Project repository](./src/capabilities/project/project-repository.pg.ts) implements a command port; [Project queries](./src/capabilities/project/project-queries.ts) own caller-facing reads.
- [Workspace runtime](./src/capabilities/workspace/index.ts) owns Workspace creation Commands, user-authorized creation operations, and queries.
- [Integration runtime](./src/capabilities/integrations) owns provider execution and credential handling.
- [Workspace Invitation runtime](./src/capabilities/workspace-invitation/index.ts) owns server-only invitation Commands, management, and session-authorized acceptance. Domain schemas and pure rules are shared, not an optimistic executor.

### Project imports

[ADR-0009](../../docs/adr/0009-credential-independent-project-identity.md) records the identity, pairing, and disconnect tradeoffs.

Connecting Linear only validates and stores credentials. An explicit import fetches all accessible project pages and creates ordinary editable Projects, using the same defaults as normal creation. Server-owned import operations invoke the Project module's public `ProjectOperations.create` alongside private relationship persistence. Normal RPC creation adapts a materialized Command into the same operation; system-derived Projects are constructed directly, not through synthetic create Commands. The runtime supplies Project/Client repository adapters, and nested creation remains inside the import's atomic scope.

`project_integrations` stores only source identity and its local Project relationship, not external metadata or credentials. Identity includes provider and provider-defined source scope (Linear organization ID). Database constraints enforce one-to-one pairing within a Workspace, and relationships survive disconnection. Repeated imports skip a source already linked in the Workspace, preserving local edits. Each import's Projects and relationships commit atomically. Concurrent imports can conflict on uniqueness; a failed import rolls back instead of creating duplicate Projects. Deleting a local Project currently deletes its relationship; a later import can create a new copy. Ongoing sync, selection, and linking to existing Projects are not implemented.

Project list and detail queries include `externalProject` with only the provider, or `null` for native Projects. External scope and project IDs remain internal to persistence and imports. The runtime read model joins the relationship directly; the Project entity and write operations remain independent of it. Future billing and time exports are separate from this upstream relationship.

[Architecture](../../docs/architecture.md#server-execution) owns trusted actor scope, execution lifetime, and transaction contracts. [Workspace access workflows](../../docs/guides/workspace-access.md) describes membership and invitation behavior.

## Verification

Run `vp run @recount/runtime-server#test`. [Integration tests](tests) exercise capability workflows, persistence, and queries; isolated encryption tests remain beside their implementation. [Client assignment tests](tests/client/archive-and-assignment.test.ts) are a useful starting example. Reuse [entity fixtures](tests/fixtures/workspace.ts) and the [runtime harness](tests/harness/runtime.ts) for common setup, supplying the database and capabilities explicitly and selecting authority per execution; [test support](../../docs/guides/testing.md) explains composition and lifetime. Full repository verification is `vp run ready`.
