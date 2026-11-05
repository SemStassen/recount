# Server runtime

Concrete server execution: SQL repositories (`*.pg.ts`), caller-facing queries, server-only operations, external providers, authentication (`src/auth`), and execution roots (`src/execution`). Capabilities are in `src/capabilities`. `index.ts` exposes Commands, operations and queries. `adapters.ts` exposes the Layers for assembly.

- [userExecutionLayer](src/execution/user-execution-layer.ts) and [workspaceExecutionLayer](src/execution/workspace-execution-layer.ts) assemble per-request services ([server execution](../../docs/architecture.md#server-execution)).
- [Project repository](src/capabilities/project/project-repository.pg.ts) implements a domain port. [Project queries](src/capabilities/project/project-queries.ts) own reads.
- [Connector](src/capabilities/connector) owns what Imports and Connected Integrations share: the Integration Provider API clients, credentials, External Scope listing, and the Client Link and Project Link links. [Integration](src/capabilities/integration) owns Connected Integrations and their encrypted credentials. [Import](src/capabilities/import) owns previews and applied Imports. Imports write links through `LinkOperations`, as parts of the Import composition, and read stored credentials through the Integration lookup port. For [Workspace invitations](src/capabilities/workspace-invitation/index.ts), refer to [workspace access](../../docs/guides/workspace-access.md).

## Project imports

[ADR-0009](../../docs/adr/0009-credential-independent-project-identity.md) explains identity, repeat imports and local-edit preservation. [Import Operations](src/capabilities/import/import-operations.ts) coordinates imports and dispatches owner Commands within one transaction.

For seeds, execution helpers and storage harnesses, follow [test support](../../docs/guides/testing.md).
