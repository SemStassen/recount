# Server runtime

Concrete server execution: SQL repositories (`*.pg.ts`), caller-facing queries, server-only operations, external providers, authentication (`src/auth`), and execution roots (`src/execution`). Capabilities are in `src/capabilities`. `index.ts` exposes Commands, operations and queries. `adapters.ts` exposes the Layers for assembly.

- [userExecutionLayer](src/execution/user-execution-layer.ts) and [workspaceExecutionLayer](src/execution/workspace-execution-layer.ts) assemble per-request services ([server execution](../../docs/architecture.md#server-execution)).
- [Project repository](src/capabilities/project/project-repository.pg.ts) implements a domain port. [Project queries](src/capabilities/project/project-queries.ts) own reads.
- [Integrations](src/capabilities/integrations) own provider calls and encrypted credentials. For [Workspace invitations](src/capabilities/workspace-invitation/index.ts), refer to [workspace access](../../docs/guides/workspace-access.md).

## Project imports

Decisions are in [ADR-0009](../../docs/adr/0009-credential-independent-project-identity.md). A Linear connection only validates and stores credentials. An import fetches each accessible project page. In one transaction, it calls `ProjectOperations.create` for each new project and stores the private relationship. `project_integrations` stores only the source identity and the Project link. Queries expose `externalProject` as only the provider, or `null`.

Tests use [seeds](seed) (preview deployments also use them), [pgliteRuntimeTestLayer](tests/harness/runtime.ts), and `asMember` or `asUser`. Refer to [test support](../../docs/guides/testing.md).
