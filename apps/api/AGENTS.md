# API

HTTP/RPC handlers, authentication middleware, trusted actor resolution and server composition. Domain workflows are in [domain](../../packages/domain/AGENTS.md). Execution and queries are in [runtime-server](../../packages/runtime-server/AGENTS.md). Wire contracts are in [protocol](../../packages/protocol/AGENTS.md).

- [composition.ts](src/composition.ts) owns routes, services and the error reporter. `/health` checks database access.
- [worker.ts](src/worker.ts) selects deployment bindings and sets the trusted origins. These are the web origin and, locally, desktop at `http://localhost:3001`. It builds the Hyperdrive, database, auth and HTTP wiring for each invocation (refer to [server execution](../../docs/architecture.md#server-execution)).
- [withWorkspaceExecution](src/rpc/with-workspace-execution.ts) provides Workspace execution for each request, after middleware sets the authority. [sync.ts](src/rpc/sync.ts) applies pushed Sync Commands. Read and server-only handlers, such as [project.ts](src/rpc/project.ts), return domain errors unchanged and map transport outcomes, such as malformed input. Authorization and provider-credential refusals are still mapped to `Forbidden` and `BadRequest`.
- [application-secrets.ts](src/application-secrets.ts) reads `.env.development` locally, and the Secrets Store in production.
- `Mailer` goes through a service binding to the [notifications Worker](../notifications/src/worker.ts); each method uses `Effect.orDie`, because the binding can return remote defects as typed failures.
