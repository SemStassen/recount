# Server runtime

Concrete server execution: SQL repositories (`*.pg.ts`), caller-facing queries, server-only operations, external providers, authentication (`src/auth`), and execution roots (`src/execution`). Capabilities are in `src/capabilities`. `index.ts` exposes Commands, operations and queries. `adapters.ts` exposes the Layers for assembly.

- [userExecutionLayer](src/execution/user-execution-layer.ts) and [workspaceExecutionLayer](src/execution/workspace-execution-layer.ts) assemble per-request services ([server execution](../../docs/architecture.md#server-execution)).
- [Project repository](src/capabilities/project/project-repository.pg.ts) implements a domain port. [Project queries](src/capabilities/project/project-queries.ts) own reads.
- [Connections](src/capabilities/connections) own what Imports and Connected Integrations share: the Integration Provider API clients, credentials, External Scope listing, and the Integration Client and Integration Project links. [Integrations](src/capabilities/integrations) own Connected Integrations and their encrypted credentials. [Imports](src/capabilities/imports) own previews and applied Imports. Imports write links through `LinkOperations` and read stored credentials through the Integrations lookup port. For [Workspace invitations](src/capabilities/workspace-invitation/index.ts), refer to [workspace access](../../docs/guides/workspace-access.md).

## Project imports

[ADR-0009](../../docs/adr/0009-credential-independent-project-identity.md) explains identity, repeat imports and local-edit preservation. [Import Operations](src/capabilities/imports/import-operations.ts) coordinates imports and dispatches owner Commands within one transaction.

For seeds, execution helpers and storage harnesses, follow [test support](../../docs/guides/testing.md).
