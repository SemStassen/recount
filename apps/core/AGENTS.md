# Core

The hosts of the core: [runtime-server's `coreHttpLayer`](../../packages/runtime-server/src/http/core-http-layer.ts), with its routes, both RPC doors, Better Auth and services. This app only binds the core to a host. The production host is a private Cloudflare Worker. It has no route and no `workers.dev` URL. Only service bindings reach it: the [client API](../client-api/AGENTS.md) forwards the requests of the apps.

- [worker.ts](src/worker.ts) selects deployment bindings and sets the trusted origins. These are the web origin and, locally, desktop. It builds the Hyperdrive, database, auth and HTTP wiring for each invocation (refer to [server execution](../../docs/architecture.md#server-execution)). It runs next to the database with the placement hint. Placement applies only to `fetch`, so hosts call the core only through the `fetch` of the binding.
- Better Auth's base URL is the client API origin (`CLIENT_API_ORIGIN`), because browsers and desktop reach the auth routes there. `MCP_ORIGIN` gives Better Auth the MCP origin, so the tokens are for the MCP resources.
- Locally the core serves uploads itself at `localUploadsPath`, through the client API. It keeps a local URL on `http://localhost:8006`, because presigned local uploads go to the Worker that holds the bucket. Thus locally, every route of the core, also `/rpc/mcp`, answers on that port directly. Only remote stages are private.
- [adapters/](src/adapters) implement the ports of the core in `@recount/runtime-server/ports` on Cloudflare: R2 file storage and rate limits. Every stage shares the rate limit counters, because namespace IDs are per account.
- [application-secrets.ts](src/application-secrets.ts) reads `.env.development` locally, and the Secrets Store in production. No other Worker reads a secret.
- `Mailer` goes through a service binding to the [notifications Worker](../notifications/src/worker.ts); each method uses `Effect.orDie`, because the binding can return remote defects as typed failures.

## Bun host

[bun.ts](src/bun.ts) serves the same `coreHttpLayer` on Bun. It proves the path off Cloudflare ([vendors](../../docs/architecture.md#vendors)): the HTTP server, Postgres, Better Auth and both RPC doors. It is not a production host. Do not deploy it. It refuses to start unless `RECOUNT_NON_PRODUCTION_HOST` is `1`.

- It reads its configuration from the environment: `HOST`, `PORT`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `ENCRYPTION_KEY`, `CLIENT_API_ORIGIN`, `WEB_APP_ORIGIN` and `MCP_ORIGIN`. Run it with `bun --no-env-file`, because Bun otherwise reads the `.env` files of the folder.
- It builds the core once for the process. It connects to Postgres directly, with no Hyperdrive.
- It logs JSON lines. Mail goes to the log, including each sign-in code. The log keeps only the kind of mail and IDs, never addresses or message text. Every rate limit allows. File storage refuses with a defect, so uploads and stored files fail.
- `coreHttpLayer` has no CORS, no path allowlist and no rate limit on the `mcp` door. Thus the Bun host serves every route of the core, also `/rpc/mcp`. Anyone who reaches its port can call the `mcp` door with an access token, with no rate limit. A host must stand in front of it and forward only the paths of the client API, as the client API does on Cloudflare.
- Better Auth reads the client IP only from `cf-connecting-ip`. Without a proxy that sets it, sessions have no IP address.
- [The process test](tests/bun-host.process.test.ts) boots it against the native PostgreSQL harness ([test support](../../docs/guides/testing.md#native-postgresql-concurrent-transactions)). It needs Docker. [core-bun.yml](../../.github/workflows/core-bun.yml) runs it on each pull request.
