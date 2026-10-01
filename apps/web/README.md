# Web composition

`@recount/web` is the browser composition root for [the shared interface](../../packages/interface/README.md). Start with [main.tsx](src/main.tsx). Shared routes and product UI live in interface; the host supplies browser-safe platform capabilities without introducing Electron dependencies.

Browser query/mutation state uses the authoritative backend. A future client command runtime remains deferred under [ADR-0003](../../docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md); host composition does not implement prediction or reconciliation.

Run `vp run @recount/web#dev` (port 3000). The [manifest](package.json) defines available commands. Shared UI tests run with `vp run @recount/interface#test`; full repository verification is `vp run ready`.
