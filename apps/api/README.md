# API

HTTP/RPC handlers, authentication middleware, trusted actor resolution and server composition. Domain workflows live in [domain](../../packages/domain/README.md), execution and queries in [runtime-server](../../packages/runtime-server/README.md), wire contracts in [protocol](../../packages/protocol/README.md).

- [composition.ts](src/composition.ts) owns routes, services and the error reporter. `/health` checks database access.
- [worker.ts](src/worker.ts) selects deployment bindings, sets the trusted origins (the web origin, plus desktop at `http://localhost:3001` locally), and builds Hyperdrive, database, auth and HTTP wiring per invocation (see [server execution](../../docs/architecture.md#server-execution)).
- [withWorkspaceExecution](src/rpc/with-workspace-execution.ts) provides per-request Workspace execution once middleware has established authority. Handlers such as [project.ts](src/rpc/project.ts) materialize Commands and map expected errors to wire errors.
- [application-secrets.ts](src/application-secrets.ts) reads `.env.development` locally and Secrets Store in production.
- `Mailer` goes through a service binding to the [notifications Worker](../notifications/src/worker.ts); each method is normalized with `Effect.orDie` because the binding can surface remote defects as typed failures.
