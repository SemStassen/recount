# API

The Cloudflare Worker that hosts the server. The server itself, with its routes, RPC handlers, middleware and services, is [runtime-server's `serverHttpLayer`](../../packages/runtime-server/src/http/server-http-layer.ts). This app only binds it to Cloudflare.

- [worker.ts](src/worker.ts) selects deployment bindings and sets the trusted origins. These are the web origin and, locally, desktop at `http://localhost:3001`. It builds the Hyperdrive, database, auth and HTTP wiring for each invocation (refer to [server execution](../../docs/architecture.md#server-execution)). Locally the server hosts uploads itself at `localUploadsPath`.
- [adapters/](src/adapters) implement the ports of the API server in `@recount/runtime-server/ports` on Cloudflare: R2 file storage and rate limits. Every stage shares the rate limit counters, because namespace IDs are per account.
- The [MCP Worker](../mcp/src/worker.ts) serves the MCP server. This Worker gives Better Auth the MCP origin in `MCP_ORIGIN`, so the tokens are for the MCP resources.
- [application-secrets.ts](src/application-secrets.ts) reads `.env.development` locally, and the Secrets Store in production.
- `Mailer` goes through a service binding to the [notifications Worker](../notifications/src/worker.ts); each method uses `Effect.orDie`, because the binding can return remote defects as typed failures.
