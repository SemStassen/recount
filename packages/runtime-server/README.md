# Authoritative server runtime

`@recount/runtime-server` supplies concrete server adapters and execution: database repositories, caller-facing queries, server-only operations, external providers, and runtime composition. It implements the contracts of [capability modules](../modules/README.md); database/provider behavior stays here so those modules remain agnostic to a future client executor.

## Start here

- [WorkspaceExecutionLayer](src/workspace-execution-layer.ts) assembles the Workspace-scoped graph and keeps repository implementations private.
- [Project repository](src/modules/project/project-repository.ts) implements a command port; [Project queries](src/modules/project/project-queries.ts) own caller-facing reads.
- [Operations entry point](src/operations/index.ts) exposes application workflows such as session-authorized creation of a Workspace.
- [Integration runtime](src/modules/integrations) owns provider execution and credential handling.

The backend supplies a trusted actor after authentication and membership resolution. Workspace-bound repositories retain that verified partition in their predicates. Per-request execution Layers reuse application-scoped infrastructure; they do not recreate pools or accept command-provided Workspace authority. [ADR-0005](../../docs/adr/0005-request-scoped-workspace-execution.md).

Shared command workflows own their atomic scope via `Transaction`; the [server adapter](src/shared) supplies concrete guarantees. SQL isolation/locking is not a requirement to put SQL into the module. A future client adapter must define suitable semantics before reuse. [Architecture](../../docs/module-and-runtime-architecture.md), [ADR-0002](../../docs/adr/0002-command-side-repositories-and-runtime-owned-reads.md).

## Verification

Run `vp run @recount/runtime-server#test`. [Integration tests](tests) exercise capability workflows, persistence, and queries; isolated encryption tests remain beside their implementation. [Client assignment tests](tests/client/archive-and-assignment.test.ts) are a useful starting example. Full repository verification is `vp run ready`.
