# Server runtime

Concrete server execution: SQL repositories (`*.pg.ts`), caller-facing queries, server-only operations, external providers, authentication (`src/auth`), and execution roots (`src/execution`). Capabilities live in `src/capabilities`; `index.ts` exposes Commands, operations and queries, `adapters.ts` the Layers for assembly.

- [UserExecutionLayer](src/execution/user-execution-layer.ts) and [WorkspaceExecutionLayer](src/execution/workspace-execution-layer.ts) assemble per-request services ([server execution](../../docs/architecture.md#server-execution)).
- [Project repository](src/capabilities/project/project-repository.pg.ts) implements a domain port; [Project queries](src/capabilities/project/project-queries.ts) own reads.
- [Integrations](src/capabilities/integrations) own provider calls and encrypted credentials. [Workspace invitations](src/capabilities/workspace-invitation/index.ts): see [workspace access](../../docs/guides/workspace-access.md).

## Project imports

Decisions are in [ADR-0009](../../docs/adr/0009-credential-independent-project-identity.md). Connecting Linear only validates and stores credentials. An import fetches every accessible project page and calls `ProjectOperations.create` for each new one, alongside private relationship persistence, in one transaction. `project_integrations` stores only source identity and the Project link. Queries expose `externalProject` as just the provider, or `null`.

Tests: [seeds](seed) (also used by preview deployments), [RuntimeTestLayer](tests/harness/runtime.ts) and `asMember` / `asUser`; see [test support](../../docs/guides/testing.md).
