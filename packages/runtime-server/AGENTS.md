# Server runtime

Concrete server execution: SQL repositories (`*.pg.ts`), caller-facing queries, server-only operations, external providers, authentication (`src/auth`), execution roots (`src/execution`) and the transport edge. Capabilities are in `src/capabilities`. `index.ts` exposes operations and queries. Commands that a client causes live in domain. `adapters.ts` exposes the Layers for assembly.

- The edge folders are the only code that speaks a transport. [`src/rpc`](src/rpc) holds the AppRpcs handlers and middleware; each handler wraps one invocation in `withUserExecution` or `withWorkspaceExecution`, passes the decoded Command or payload to its Operation or Query without making a Command, and returns domain errors unchanged. [`src/http`](src/http) holds routes and [`serverHttpLayer`](src/http/server-http-layer.ts), the whole server that a host builds. Code below the edge never imports protocol, `effect/rpc` or `effect/http-api`, and takes only outbound clients from `effect/http`.
- A host imports `./http` and implements `./ports` (file storage, rate limits). Nothing else is exported, apart from seeds for the preview database.
- [userExecutionLayer](src/execution/user-execution-layer.ts) and [workspaceExecutionLayer](src/execution/workspace-execution-layer.ts) assemble per-request services ([server execution](../../docs/architecture.md#server-execution)).
- [Project repository](src/capabilities/project/project-repository.pg.ts) implements a domain port. [Project queries](src/capabilities/project/project-queries.ts) own reads.
- [Connector](src/capabilities/connector) owns what Imports and Integrations share: the Integration Provider API clients, credentials, External Scope listing, and the SQL link adapters for `@recount/domain/connector/ports`. [Integration](src/capabilities/integration) owns Integrations and their encrypted credentials. [Import](src/capabilities/import) owns previews and applied Imports. Imports dispatch `CreateClient`, `LinkClient`, `CreateProject` and `LinkProject` Sync Commands through `NestedCommandDispatcher` and read stored credentials through the Integration lookup port. Server-only Action Operations open Workspace transactions through `WorkspaceTransaction` and run post-commit side effects such as invitation and suspension mail after the transaction commits. For [Workspace invitations](src/capabilities/workspace-invitation/index.ts), refer to [workspace access](../../docs/guides/workspace-access.md).

## Project imports

[ADR-0009](../../docs/adr/0009-credential-independent-project-identity.md) explains identity, repeat imports and local-edit preservation. [Import Operations](src/capabilities/import/import-operations.ts) plans against current Client and Project Links inside a single locked `NestedCommandDispatcher.withTransaction` scope, so every Import is all-or-nothing and idempotent across retries.

For seeds, execution helpers and storage harnesses, follow [test support](../../docs/guides/testing.md).
