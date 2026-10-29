# App UI

The browser-safe React application that web and desktop share. Guides: [frontend](../../docs/guides/frontend.md), [StyleX](../../docs/guides/stylex.md), [time zones](../../docs/guides/time-zones.md).

- [main.tsx](src/main.tsx) composes the app. [routes](src/routes) own routing and route loading.
- [features](src/features) own capability screens, such as [Time Tracking](src/features/time-tracking/time-tracking-page.tsx) and its [calendar](src/features/time-tracking/calendar/README.md).
- [atoms](src/atoms) own query and mutation state.
- [components](src/components) own repeated Recount patterns and library adapters. Generic primitives go in [ui](../ui/README.md).
- [host](src/host/index.ts) defines the capabilities that web and desktop implement.

After a route change, generate `src/routeTree.gen.ts` again with `vp run @recount/app-ui#generate-routes`.
