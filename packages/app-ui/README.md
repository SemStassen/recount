# App UI

The browser-safe React application that web and desktop share. Guides: [frontend](../../docs/guides/frontend.md), [StyleX](../../docs/guides/stylex.md), [time zones](../../docs/guides/time-zones.md).

- [main.tsx](src/main.tsx) composes the app. [routes](src/routes) own routing and route loading. Pages live in features.
- [features](src/features) own product areas and their pages, such as [Time Tracking](src/features/time-tracking/time-tracking-page.tsx) and its [calendar](src/features/time-tracking/calendar/README.md).
- [atoms](src/atoms) own all server query and mutation state.
- [components](src/components) own repeated Recount patterns and library adapters that two or more areas use. Generic primitives go in [ui](../ui/README.md).
- [host](src/host/index.ts) defines the capabilities that web and desktop implement.

For route generation, follow [generated-file rules](../../AGENTS.md#tooling).
