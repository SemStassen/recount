# Landing

The public page at `recount.dev`. It is a TanStack Start app. The [Worker declaration](worker.ts) builds it with Vite. The build prerenders each page to static HTML, which Cloudflare serves as an asset.

- [Routes](src/routes) hold the page. [The root route](src/routes/__root.tsx) owns the document and its stylesheets.
- Alchemy passes the web app URL as `VITE_WEB_APP_URL`. [env.ts](src/env.ts) validates it.
- `vp run ready` does not build this app. The prerender needs `VITE_WEB_APP_URL`, and only the deploy supplies it.
