# Core

The private Cloudflare Worker that hosts the core: [runtime-server's `coreHttpLayer`](../../packages/runtime-server/src/http/core-http-layer.ts), with its routes, both RPC doors, Better Auth and services. This app only binds it to Cloudflare. It has no route and no `workers.dev` URL. Only service bindings reach it: the [client API](../client-api/AGENTS.md) forwards the requests of the apps.

- [worker.ts](src/worker.ts) selects deployment bindings and sets the trusted origins. These are the web origin and, locally, desktop. It builds the Hyperdrive, database, auth and HTTP wiring for each invocation (refer to [server execution](../../docs/architecture.md#server-execution)). It runs next to the database with the placement hint. Placement applies only to `fetch`, so hosts call the core only through the `fetch` of the binding.
- Better Auth's base URL is the client API origin (`CLIENT_API_ORIGIN`), because browsers and desktop reach the auth routes there. `MCP_ORIGIN` gives Better Auth the MCP origin, so the tokens are for the MCP resources.
- Locally the core serves uploads itself at `localUploadsPath`, through the client API. It keeps a local URL on `http://localhost:8006`, because presigned local uploads go to the Worker that holds the bucket. Thus locally, every route of the core, also `/rpc/mcp`, answers on that port directly. Only remote stages are private.
- [adapters/](src/adapters) implement the ports of the core in `@recount/runtime-server/ports` on Cloudflare: R2 file storage and rate limits. Every stage shares the rate limit counters, because namespace IDs are per account.
- [application-secrets.ts](src/application-secrets.ts) reads `.env.development` locally, and the Secrets Store in production. No other Worker reads a secret.
- `Mailer` goes through a service binding to the [notifications Worker](../notifications/src/worker.ts); each method uses `Effect.orDie`, because the binding can return remote defects as typed failures.
