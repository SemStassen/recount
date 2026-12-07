# MCP

The Cloudflare Worker that hosts the MCP server on its own subdomain, such as `mcp.recount.dev`. The server itself, with the MCP resources and their protected resource metadata, is [runtime-server's `mcpHttpLayer`](../../packages/runtime-server/src/http/mcp-http-layer.ts). This app only binds it to Cloudflare. [ADR-0015](../../docs/adr/0015-mcp-server-design.md#host) gives the reasons for a separate Worker.

- [worker.ts](src/worker.ts) builds the Hyperdrive, database and HTTP wiring for each invocation, as the core does (refer to [server execution](../../docs/architecture.md#server-execution)). Its own URL is the MCP origin. `API_ORIGIN` is the client API, where the authorization server answers. The MCP Worker fetches the JWKS from there, so it reads no secret.
- [adapters/](src/adapters) implement its ports in `@recount/runtime-server/ports` on Cloudflare: the code executor, a Dynamic Worker through a Worker Loader binding (Workers Paid plan), and the MCP call rate limit. Every stage shares the rate limit counter, because namespace IDs are per account.
- `@cloudflare/codemode` imports `cloudflare:workers`. The code executor loads it with `import()` when it runs, because a deploy cannot load that module.
- Locally, the Worker runs on `http://localhost:8005`. `vp run dev` starts it with the stack. `vp run @recount/mcp#dev` starts only this Worker.
