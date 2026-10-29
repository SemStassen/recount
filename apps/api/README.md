# API

HTTP/RPC handlers, authentication middleware, trusted actor resolution and server composition. Domain workflows are in [domain](../../packages/domain/README.md). Execution and queries are in [runtime-server](../../packages/runtime-server/README.md). Wire contracts are in [protocol](../../packages/protocol/README.md).

- [composition.ts](src/composition.ts) owns routes, services and the error reporter. `/health` checks database access.
- [worker.ts](src/worker.ts) selects deployment bindings and sets the trusted origins. These are the web origin and, locally, desktop at `http://localhost:3001`. It builds the Hyperdrive, database, auth and HTTP wiring for each invocation (refer to [server execution](../../docs/architecture.md#server-execution)).
- [withWorkspaceExecution](src/rpc/with-workspace-execution.ts) provides Workspace execution for each request, after middleware sets the authority. [sync.ts](src/rpc/sync.ts) applies pushed Workspace Commands. Read and server-only handlers, such as [project.ts](src/rpc/project.ts), map expected errors to wire errors.
- [application-secrets.ts](src/application-secrets.ts) reads `.env.development` locally, and the Secrets Store in production.
- `Mailer` goes through a service binding to the [notifications Worker](../notifications/src/worker.ts); each method uses `Effect.orDie`, because the binding can return remote defects as typed failures.
