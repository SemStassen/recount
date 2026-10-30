# Frontend

Forms, query state, route loading and UI composition in [app-ui](../../packages/app-ui/README.md) and [ui](../../packages/ui/README.md).

## Forms and sparse updates

Build form schemas from canonical entity fields. Form state is the schema's `Encoded` side (`const defaultValues: typeof schema.Encoded = …`), and decoding is the only way to domain values: decode on submit, and decode a live draft through the same schema when reading it as domain values, never re-brand fields by hand. The installed TanStack Form integration validates without replacing state with decoded output. Start from [create-project-dialog.tsx](../../packages/app-ui/src/features/project/create-project-dialog.tsx) and [app-form.tsx](../../packages/app-ui/src/components/app-form.tsx).

A create dialog is a form with a submit button: the entity does not exist until the user submits it.

An edit page has no save button. [useCommitForm](../../packages/app-ui/src/hooks/use-commit-form.ts) gives each field its own commit:

- A text field commits when it loses focus or when the user presses Enter. Escape puts back the committed value. A choice control, such as a select, switch or combobox, commits when the user chooses. The color picker commits when its popover closes, because a drag changes the value many times.
- A commit pushes the owner's Command with a Patch of that field only. [changedValues](../../packages/app-ui/src/lib/utils/changed-values.ts) makes the Patch, so a value that did not change pushes nothing. An explicit `null` or `false` is intent.
- An invalid value stays in the field with its error, and pushes nothing. A failed push keeps the edit and shows a toast, so the user can correct it or press Escape.
- A field without an edit follows the committed value, also when a refresh brings a change from another device. A field with an edit keeps it.
- A form that unmounts commits its fields, because leaving the page does not blur the focused field.

A field of another capability is its own control that carries its Command, for example [HourlyRateField](../../packages/app-ui/src/features/billing/hourly-rate-field.tsx) on the Project page. Thus one page can show the fields of two owners without a composition.

Controls convert between widget values and form input. Option values are stable primitives, such as ids. An option value can also be an Effect value when the control needs more than an identity, and then the control compares options with its `Equivalence` (`isItemEqualToValue`). For example, the time picker uses `DateTime.Zoned`, because its labels need the zone, and the form field stores epoch milliseconds. Clearing a nullable selection is not the same as selecting a distinct item.

## Query state and routes

[atoms/rpc.ts](../../packages/app-ui/src/atoms/rpc.ts) and [atoms/workspace-rpc.ts](../../packages/app-ui/src/atoms/workspace-rpc.ts) decode responses and supply Workspace transport context.

- Query atoms yield `AsyncResult`. Render them with [QueryResult](../../packages/app-ui/src/components/query-result.tsx), or with `useWorkspaceAtomSuspense` where a loader already loaded the data. Both keep the last value when a refresh fails, and show Reload only when there is no value. Do not fall back to an empty array. It hides failures.
- Every user-visible failure goes through [failureMessage](../../packages/app-ui/src/lib/failure-message.ts). Its map is partial and keyed by the errors the RPC declares, so a stale or misspelled key fails to compile.
- Queries revalidate on mount or window focus when they are older than ten seconds ([revalidation.ts](../../packages/app-ui/src/atoms/revalidation.ts)). Writes to Workspace data push a Command with [usePushCommand](../../packages/app-ui/src/hooks/use-push-command.ts). An accepted push refreshes all mounted queries of the Workspace, because the server decides which tables a Command changes. Server-only mutations (imports, invitations, support) invalidate [reactivity keys](../../packages/app-ui/src/atoms/reactivity-keys.ts), scoped by Workspace and data kind. Writes do not patch cached queries.
- Components subscribe to query atoms for changing data. Loaders prewarm, check existence, or compute route-owned metadata. Refresh the router only when that metadata must be computed again. Example: [project detail](../../packages/app-ui/src/routes/_authenticated/_workspace/$workspaceSlug/_app/projects/$projectId/index.tsx).
- The Workspace root preloads Projects, Clients and Activities, and keeps them subscribed while the Workspace is open. Their 30-second idle TTL only covers the handoff from loader to layout. Other data loads on demand.

## Composition

Routes own routing and persistent shells. `features/` owns capability screens and their supporting UI. For example, Time Tracking keeps the page, calendar, editor and suggestions together. Extract shared UI only for a real second caller.

`@recount/ui` owns generic accessibility, positioning and control anatomy. Features own text, actions and outcomes. A repeated complete product pattern becomes an `App…` component in app-ui. Wrappers keep the props and children of the wrapped primitive through `BaseProps`. `StyleXProps` is the separate styling contract. Use Base UI `render` to substitute an element. When you change interactive rows, verify keyboard, focus and roles.

Compose with children before you add config props. Pass state and handlers as props before you use context. Context is for values that many unrelated descendants read, such as the app host. State lives in the component whose behavior it controls. Name props after state that the caller already has (`isSidebarOpen`), not after layout outcomes. Follow the documented composition of the library. If you do not follow it, say why.

Effect atom values belong to the registry: remounting does not reset them and idle disposal is not a semantic boundary. Treat form visibility, draft identity and Workspace/day scope as separate lifetimes.

Behavior without UI is a hook. The component that owns the behavior calls it. Use a component that renders nothing only in two cases: the effect needs a provider that the same parent renders, or the effect needs its own lifetime (conditional mounting, a separate Suspense boundary). An example is `DocumentTheme` inside the registry provider of the app.

Styling follows [StyleX](stylex.md): neutral hover and selection surfaces, orange for primary actions and emphasis, status colors always with text.
