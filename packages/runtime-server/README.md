# Authoritative server runtime

Consumer `index.ts` entry points expose Commands, operations, and queries; `composition.ts` entry points expose repository dependencies and SQL Layers for runtime assembly.

`@recount/runtime-server` supplies concrete server adapters and execution: database repositories, caller-facing queries, server-only operations, external providers, and runtime composition. It implements the contracts of [capability modules](../modules/README.md); database/provider behavior stays here so those modules remain agnostic to a future client executor.

## Start here

- [UserExecutionLayer](src/user-execution-layer.ts) assembles authenticated-user services without requiring Workspace membership.
- [WorkspaceExecutionLayer](src/workspace-execution-layer.ts) extends the user graph with Workspace-scoped services and keeps repository implementations private.
- [Project repository](src/modules/project/project-repository.ts) implements a command port; [Project queries](src/modules/project/project-queries.ts) own caller-facing reads.
- [Workspace runtime](src/modules/workspace/index.ts) owns Workspace creation Commands, user-authorized creation operations, and queries.
- [Integration runtime](src/modules/integrations) owns provider execution and credential handling.
- [Workspace Invitation runtime](src/modules/workspace-invitation/index.ts) owns server-only invitation Commands, management, and session-authorized acceptance. Domain schemas and pure rules are shared, not an optimistic executor.

### Project imports

[ADR-0009](../../docs/adr/0009-credential-independent-project-identity.md) records the identity, pairing, and disconnect tradeoffs.

Connecting Linear only validates and stores credentials. An explicit import fetches all accessible project pages and creates ordinary editable Projects, using the same defaults as normal creation. Server-owned import operations invoke the Project module's public `ProjectOperations.create` alongside private relationship persistence. Normal RPC creation adapts a materialized Command into the same operation; system-derived Projects are constructed directly, not through synthetic create Commands. The runtime supplies Project/Client repository adapters, and nested creation remains inside the import's atomic scope.

`project_integrations` stores only source identity and its local Project relationship, not external metadata or credentials. Identity includes provider and provider-defined source scope (Linear organization ID). Database constraints enforce one-to-one pairing within a Workspace, and relationships survive disconnection. Repeated imports skip a source already linked in the Workspace, preserving local edits. Each import's Projects and relationships commit atomically. Concurrent imports can conflict on uniqueness; a failed import rolls back instead of creating duplicate Projects. Deleting a local Project currently deletes its relationship; a later import can create a new copy. Ongoing sync, selection, and linking to existing Projects are not implemented.

Project list and detail queries include `externalProject` with only the provider, or `null` for native Projects. External scope and project IDs remain internal to persistence and imports. The runtime read model joins the relationship directly; the Project entity and write operations remain independent of it. Future billing and time exports are separate from this upstream relationship.

The backend supplies a trusted actor after authentication and membership resolution. Workspace-bound repositories retain that verified partition in their predicates. Per-request execution Layers reuse application-scoped infrastructure; they do not recreate pools or accept command-provided Workspace authority. [ADR-0005](../../docs/adr/0005-request-scoped-workspace-execution.md).

Shared command workflows own their atomic scope via `Transaction`; the [server adapter](src/shared) supplies concrete guarantees. SQL isolation/locking is not a requirement to put SQL into the module. A future client adapter must define suitable semantics before reuse. [Architecture](../../docs/module-and-runtime-architecture.md), [ADR-0002](../../docs/adr/0002-command-side-repositories-and-runtime-owned-reads.md).

## Verification

Run `vp run @recount/runtime-server#test`. [Integration tests](tests) exercise capability workflows, persistence, and queries; isolated encryption tests remain beside their implementation. [Client assignment tests](tests/client/archive-and-assignment.test.ts) are a useful starting example. Reuse [entity fixtures](tests/fixtures/workspace.ts) and the [runtime harness](tests/harness/runtime.ts) for common setup, supplying the database and capabilities explicitly and selecting authority per execution; [test support](../../docs/testing.md) explains composition and lifetime. Full repository verification is `vp run ready`.
