# Client API

The public Cloudflare Worker of the apps, on `client-api.recount.dev`. It forwards their requests to the [core](../core/AGENTS.md) through a service binding. It holds no database connection, secret or file storage, and it decodes no RPC.

- [client-api-http-app.ts](src/client-api-http-app.ts) is the whole server. It forwards only an exact list of paths, spelled exactly: `/rpc` (the `app` door), `/api/auth/*`, `/.well-known/*`, `/health` and, locally, the uploads at `localUploadsPath`. It answers every other path and spelling with 404, so `/rpc/mcp` and its spellings never reach the core's `mcp` door. Keep a new path exact and case-sensitive, because the core's router ignores case and folds slashes.
- It forwards each request as it is, with its URL, headers and body stream, and returns the core's response as it is, with every `set-cookie` and `set-auth-token`. The request does not follow redirects, because the auth routes answer the browser with 302. A failed binding call is 502.
- It owns CORS: cookie CORS for the trusted origins (the web origin and, locally, desktop), and open CORS without credentials for `/.well-known/*`.
- [core-binding.ts](src/core-binding.ts) binds the core with `bindWorker` and calls the native `fetch` of the binding.
- Tests use a fake core. Test the core itself in runtime-server.
- Locally, the Worker runs on `http://localhost:8004`. `vp run @recount/client-api#dev` starts it with the core.
