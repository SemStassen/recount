# Backend composition

`@recount/backend` owns HTTP/RPC handlers, authentication middleware, trusted actor resolution, and authoritative server composition. Domain workflows belong in [modules](../../packages/modules/README.md); concrete execution and query behavior belong in [runtime-server](../../packages/runtime-server/README.md); wire contracts belong in [protocol](../../packages/protocol/README.md).

Start with [composition](src/composition.ts), [server entry](src/serve.ts), and [Project RPC handlers](src/rpc/project.ts). [withWorkspaceExecution](src/rpc/with-workspace-execution.ts) supplies per-request Workspace execution after middleware establishes authority. The handler maps decoded payloads to materialized Commands and translates expected errors to safe wire variants.

Keep Commands free of caller-provided identity/role/Workspace authority. The persistent Bun server keeps database pools and other global infrastructure at application scope. The [Worker entry](src/worker.ts) builds its HTTP application per invocation so pools and the dependencies that capture them belong to the event scope, including streamed responses. Hyperdrive reuses origin-side connections, while Worker-side connections stay invocation-scoped. See [ADR-0004](../../docs/adr/0004-command-applicability-and-schema-construction-vocabulary.md) and [ADR-0005](../../docs/adr/0005-request-scoped-workspace-execution.md).

[Backend error reporting](src/error-reporter.ts) logs failures through Effect's `ErrorReporter`. [Composition](src/composition.ts) supplies the reporter to RPC handlers and the HTTP request boundary, before failures become responses.

Run `vp run @recount/backend#dev` with the environment files configured by the [manifest](package.json). Run `vp run @recount/backend#test`; the [Workspace execution test](src/rpc/with-workspace-execution.test.ts) exercises per-request actor isolation and preservation of additional handler dependencies. Full verification is `vp run ready`.

The [HTTP composition](src/composition.ts) allows credentialed requests from the local web origin (`http://localhost:3000`) and desktop origin (`http://localhost:3001`). Keep these explicit origins aligned with Better Auth's trusted origins.
