# Shared product interface

`@recount/interface` owns the browser-safe React application shared by web and desktop: routes, feature UI, forms, query/mutation state, and narrow host capability contracts. Read [the frontend guide](../../docs/frontend.md) for composition, validation, sparse updates, and query state; read [StyleX](../../docs/stylex.md) for styling and [time zones](../../docs/time-zones.md) for calendar/time work.

## Start here

- [main.tsx](src/main.tsx) composes the shared application; [routes](src/routes) own route composition and route-specific loading.
- [features](src/features) own capability screens and supporting UI, including [Time Tracking](src/features/time-tracking/time-tracking-page.tsx). [Create project](src/features/project/create-project-dialog.tsx) shows schema-input form state and submission decoding.
- [atoms](src/atoms) own browser query/mutation state. [Workspace wrappers](src/atoms/workspace-rpc.ts) provide transport context and response decoding.
- [components](src/components) own complete repeated Recount patterns and library adapters; product-neutral primitives belong in [UI](../ui/README.md).
- [platform](src/platform/index.ts) exposes browser-safe host capabilities. Web and desktop supply implementations; Electron and OS access remain with desktop.

The browser consumes server-backed reads and writes today. Query atoms and mutation wrappers are not a client command runtime. Keep domain workflows in modules and host/runtime implementations outside shared UI, preserving [the deferred client/server seam](../../docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md).

## Verification and generated routes

Run `vp run @recount/interface#test`. [Date-time utility tests](src/lib/utils/date-time.test.ts) cover calendar day bounds and time choices; isolated RPC/utility tests live beside their implementation. Calendar interval layout currently has no automated test coverage. After route changes, run `vp run @recount/interface#generate-routes`; keep `src/routeTree.gen.ts` generated. Run `vp check` after code changes and `vp run ready` for full verification.
