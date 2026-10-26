# Frontend

Forms, query state, route loading and UI composition in [app-ui](../../packages/app-ui/README.md) and [ui](../../packages/ui/README.md).

## Forms and sparse updates

Build form schemas from canonical entity fields. Form state is the schema's `Encoded` side (`const defaultValues: typeof schema.Encoded = …`), and decoding is the only way to domain values: decode on submit, and decode a live draft through the same schema when reading it as domain values, never re-brand fields by hand. The installed TanStack Form integration validates without replacing state with decoded output. Start from [create-project-dialog.tsx](../../packages/app-ui/src/features/project/create-project-dialog.tsx) and [app-form.tsx](../../packages/app-ui/src/components/app-form.tsx).

For updates, validate the full editable values, then [changedValues](../../packages/app-ui/src/lib/utils/changed-values.ts) produces a sparse Patch: omission means unchanged, explicit `null` or `false` is intent, a changed-and-reverted field drops out. It compares own fields with Effect equality; it is not a deep diff or conflict detector. If you add autosave or live refresh, decide the editing baseline: advance it after success, keep edits after failure, and handle edits made during a save.

Controls convert between widget values and form input with stable primitive option values (epoch milliseconds for instant choices). Clearing a nullable selection is not the same as selecting a distinct item.

## Query state and routes

[atoms/rpc.ts](../../packages/app-ui/src/atoms/rpc.ts) and [atoms/workspace-rpc.ts](../../packages/app-ui/src/atoms/workspace-rpc.ts) decode responses and supply Workspace transport context.

- Query atoms yield `AsyncResult`. Render them with [QueryResult](../../packages/app-ui/src/components/query-result.tsx), or `useWorkspaceAtomSuspense` where a loader already loaded the data. Both keep the last value when a refresh fails and show Reload only when there is no value. Never fall back to an empty array; it hides failures.
- Every user-visible failure goes through [failureMessage](../../packages/app-ui/src/lib/failure-message.ts). Its map is partial and keyed by the errors the RPC declares, so a stale or misspelled key fails to compile.
- Queries revalidate on mount or window focus when older than ten seconds ([revalidation.ts](../../packages/app-ui/src/atoms/revalidation.ts)). Mutations invalidate [reactivity keys](../../packages/app-ui/src/atoms/reactivity-keys.ts), scoped per Workspace and data kind; they never patch cached queries.
- Components subscribe to query atoms for changing data. Loaders prewarm, check existence, or compute route-owned metadata; refresh the router only when that metadata needs recomputing. Example: [project detail](../../packages/app-ui/src/routes/_authenticated/_workspace/$workspaceSlug/_app/projects/$projectId/index.tsx).
- The Workspace root preloads Projects, Clients and Activities and keeps them subscribed while the Workspace is open; their 30-second idle TTL only bridges the loader-to-layout handoff. Other data loads on demand.

## Composition

Routes own routing and persistent shells; `features/` owns capability screens and their supporting UI (Time Tracking keeps page, calendar, editor and suggestions together). Extract shared UI only for a real second caller.

`@recount/ui` owns generic accessibility, positioning and control anatomy; features own copy, actions and outcomes. A repeated complete product pattern becomes an `App…` component in app-ui. Wrappers keep the wrapped primitive's props and children via `BaseProps`; `StyleXProps` is the separate styling contract. Use Base UI `render` for element substitution, and verify keyboard, focus and roles when changing interactive rows.

Compose with children before adding config props. Pass state and handlers as props before reaching for context; context is for values many unrelated descendants read, like the app host. State lives in the component whose behavior it drives. Name props after state the caller already has (`isSidebarOpen`), not layout outcomes. Follow the library's documented composition, and say why when deviating.

Effect atom values belong to the registry: remounting does not reset them and idle disposal is not a semantic boundary. Treat form visibility, draft identity and Workspace/day scope as separate lifetimes.

Behavior without UI is a hook. The component that owns the behavior calls it. Use a component that renders nothing only in two cases: the effect needs a provider that the same parent renders, or the effect needs its own lifetime (conditional mounting, a separate Suspense boundary). An example is `DocumentTheme` inside the registry provider of the app.

Styling follows [StyleX](stylex.md): neutral hover and selection surfaces, orange for primary actions and emphasis, status colors always with text.
