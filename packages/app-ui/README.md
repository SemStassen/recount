# Shared application UI

`@recount/app-ui` owns the browser-safe React application shared by web and desktop: routes, feature UI, forms, query/mutation state, and narrow host capability contracts. Read [the frontend guide](../../docs/guides/frontend.md) for composition, validation, sparse updates, and query state; read [StyleX](../../docs/guides/stylex.md) for styling and [time zones](../../docs/guides/time-zones.md) for calendar/time work.

## Start here

- [main.tsx](./src/main.tsx) composes the shared application; [routes](./src/routes) own route composition and route-specific loading.
- [features](./src/features) own capability screens and supporting UI, including [Time Tracking](./src/features/time-tracking/time-tracking-page.tsx). [Create project](./src/features/project/create-project-dialog.tsx) shows schema-input form state and submission decoding.
- [atoms](./src/atoms) own browser query/mutation state. [Workspace wrappers](./src/atoms/workspace-rpc.ts) provide transport context and response decoding.
- [components](./src/components) own complete repeated Recount patterns and library adapters; product-neutral primitives belong in [UI](../ui/README.md).
- [Host contracts](./src/host/index.ts) expose browser-safe host capabilities. Web and desktop supply implementations; Electron and OS access remain with desktop.

## Verification and generated routes

Run `vp run @recount/app-ui#test`. [Date-time utility tests](./src/lib/utils/date-time.test.ts) cover calendar day bounds and time choices; isolated RPC/utility tests live beside their implementation. [Calendar integration tests](./tests/calendar/layout/clock-change-layout.test.ts) cover day/week projection, transition ranges, clipping, collision minimums, and shared scale behavior; [surface tests](./src/features/time-tracking/calendar/layout/calendar-entry-surface.test.ts) cover joined card geometry. These are not browser interaction tests. After route changes, run `vp run @recount/app-ui#generate-routes`; keep `src/routeTree.gen.ts` generated. Run `vp check` after code changes and `vp run ready` for full verification.
