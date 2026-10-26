# Landing

The public page at `recount.dev`. It is a TanStack Start app. The [Worker declaration](worker.ts) builds it with Vite and serves it with server rendering.

- [Routes](src/routes) hold the page. [The root route](src/routes/__root.tsx) owns the document and its stylesheets.
- Alchemy passes the web app URL as `VITE_WEB_APP_URL`. [env.ts](src/env.ts) validates it.
- The calendar screenshots in [public](public) come from a seeded local stack. Take new ones when the calendar changes.
