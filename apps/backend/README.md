# Backend composition

`@recount/backend` owns HTTP/RPC handlers, authentication middleware, trusted actor resolution, and authoritative server composition. Domain workflows belong in [modules](../../packages/modules/README.md); concrete execution and query behavior belong in [runtime-server](../../packages/runtime-server/README.md); wire contracts belong in [protocol](../../packages/protocol/README.md).

Start with [composition](src/composition.ts), [Worker entry](src/worker.ts), and [Project RPC handlers](src/rpc/project.ts). Composition owns routes, application services, and shared infrastructure layers. The Worker selects deployment bindings and assembles invocation-scoped Hyperdrive, database, authentication, and HTTP wiring. [withWorkspaceExecution](src/rpc/with-workspace-execution.ts) supplies per-request Workspace execution after middleware establishes authority. The handler maps decoded payloads to materialized Commands and translates expected errors to safe wire variants.

Keep Commands free of caller-provided identity/role/Workspace authority. Local development and production both use the Worker runtime. HTTP composition is acquired per invocation so pools and the dependencies that capture them belong to the event scope, including streamed responses. Production Hyperdrive reuses origin-side connections; local Hyperdrive connects to Docker PostgreSQL. Worker-side connections stay invocation-scoped. See [ADR-0004](../../docs/adr/0004-command-applicability-and-schema-construction-vocabulary.md) and [ADR-0005](../../docs/adr/0005-request-scoped-workspace-execution.md).

The [application secret bindings](src/application-secrets.ts) read local dotenv values or production account Secrets Store keys. See [deployment setup](../../docs/guides/deployment.md) for provisioning and [development setup](../../docs/guides/development.md) for local configuration.

[Backend error reporting](src/error-reporter.ts) logs failures through Effect's `ErrorReporter`. [Composition](src/composition.ts) supplies the reporter to RPC handlers and the HTTP request boundary, before failures become responses.

Run `vp run @recount/backend#dev` to select the API and its dependencies. Run `vp run @recount/backend#test`; the [Workspace execution test](src/rpc/with-workspace-execution.test.ts) exercises per-request actor isolation and preservation of additional handler dependencies. Full verification is `vp run ready`.

The [HTTP composition](src/composition.ts) and Better Auth share the deployment-derived web origin; local development also trusts desktop at `http://localhost:3001`. `/health` checks database access. The Worker supplies `Mailer` through a private service binding to the [notifications Worker](../notifications/src/worker.ts), which owns email rendering and the Cloudflare email binding; see [email deployment](../../docs/guides/deployment.md#email-sending).
