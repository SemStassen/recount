# Backend composition

`@recount/backend` owns HTTP/RPC handlers, authentication middleware, trusted actor resolution, and authoritative server composition. Domain workflows belong in [modules](../../packages/modules/README.md); concrete execution and query behavior belong in [runtime-server](../../packages/runtime-server/README.md); wire contracts belong in [protocol](../../packages/protocol/README.md).

Start with [composition](src/composition.ts), [server entry](src/serve.ts), and [Project RPC handlers](src/rpc/project.ts). [withWorkspaceExecution](src/rpc/with-workspace-execution.ts) supplies per-request Workspace execution after middleware establishes authority. The handler maps decoded payloads to materialized Commands and translates expected errors to safe wire variants.

Keep Commands free of caller-provided identity/role/Workspace authority. Database pools and other global infrastructure remain application-scoped. See [ADR-0004](../../docs/adr/0004-command-applicability-and-schema-construction-vocabulary.md) and [ADR-0005](../../docs/adr/0005-request-scoped-workspace-execution.md).

Run `vp run @recount/backend#dev` with the environment files configured by the [manifest](package.json). Run `vp run @recount/backend#test`; [Workspace RPC execution tests](tests/rpc/workspace-execution.test.ts) exercise authentication and execution composition. Full verification is `vp run ready`.

The backend's `BackendCorsLayer` allows credentialed requests from the local web origin (`http://localhost:3000`) and desktop origin (`http://localhost:3001`). Keep these explicit origins aligned with Better Auth's trusted origins; [browser-origin tests](src/composition.test.ts) cover response and preflight headers.
