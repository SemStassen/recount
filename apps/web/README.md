# Web composition

`@recount/web` is the browser composition root for [the shared interface](../../packages/interface/README.md). Start with [main.tsx](src/main.tsx). Shared routes and product UI live in interface; the host supplies browser-safe platform capabilities without introducing Electron dependencies.

Run `vp run @recount/web#dev` (port 3000). The [manifest](package.json) defines available commands. Shared UI tests run with `vp run @recount/interface#test`; full repository verification is `vp run ready`.
