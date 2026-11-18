# Frontend

Forms, query state, route loading and UI composition in [app-ui](../../packages/app-ui/README.md) and [ui](../../packages/ui/README.md).

## Forms and sparse updates

Report operation outcomes with `useExitToast`. Do not write an `Exit.match` that only adds toasts.

Build form schemas from canonical entity fields. Form state is the schema's `Encoded` side (`const defaultValues: typeof schema.Encoded = …`), and decoding is the only way to domain values: decode on submit, and decode a live draft through the same schema when reading it as domain values, never re-brand fields by hand. The installed TanStack Form integration validates without replacing state with decoded output. Start from [create-project-dialog.tsx](../../packages/app-ui/src/features/projects/create-project-dialog.tsx) and [app-form.tsx](../../packages/app-ui/src/components/app-form.tsx).

Render a form as `<form.AppForm><form.Form>`. `form.Form` stops the native submit, keeps it from reaching a form it renders inside, and calls `form.handleSubmit`, and `form.AppForm` gives `form.Form` and `form.SubmitButton` the form, so put it around both. When a submit button sits outside the form element, put `form.AppForm` around both and point the button at the form with `form={formId}`.

For updates, validate all editable values. Then [changedValues](../../packages/app-ui/src/lib/changed-values.ts) makes a sparse Patch:

- An omitted field is unchanged.
- An explicit `null` or `false` is intent.
- A field that changed and then changed back is not in the Patch.

It compares own fields with Effect equality. It is not a deep diff or a conflict detector. If you add autosave or live refresh, decide the editing baseline. Move it forward after success, keep edits after failure, and handle edits made during a save.

Controls convert between widget values and form input. Option values are stable primitives, such as ids. An option value can also be an Effect value when the control needs more than an identity, and then the control compares options with its `Equivalence` (`isItemEqualToValue`). For example, the time picker uses `DateTime.Zoned`, because its labels need the zone, and the form field stores epoch milliseconds. Clearing a nullable selection is not the same as selecting a distinct item.

## Query state and routes

[atoms/rpc.ts](../../packages/app-ui/src/atoms/rpc.ts) and [atoms/workspace-rpc.ts](../../packages/app-ui/src/atoms/workspace-rpc.ts) decode responses and supply Workspace transport context.

- Query atoms yield `AsyncResult`. Render them with [QueryResult](../../packages/app-ui/src/components/query-result.tsx), or with `useWorkspaceAtomSuspense` where a loader already loaded the data. Both keep the last value when a refresh fails, and show Reload only when there is no value. Do not fall back to an empty array. It hides failures.
- Every user-visible failure goes through [failureMessage](../../packages/app-ui/src/lib/failure-message.ts). Its map is partial and keyed by the errors the RPC declares, so a stale or misspelled key fails to compile.
- Queries revalidate on mount or window focus when they are older than ten seconds ([revalidation.ts](../../packages/app-ui/src/atoms/revalidation.ts)). Writes to Workspace data push their Commands with [usePushCommands](../../packages/app-ui/src/sync/use-push-commands.ts). An accepted push refreshes all mounted queries of the Workspace, because the server decides which tables a Command changes. Server-only mutations (imports, invitations, support) invalidate [reactivity keys](../../packages/app-ui/src/atoms/reactivity-keys.ts), scoped by Workspace and data kind. Writes do not patch cached queries.
- Components subscribe to query atoms for changing data. Loaders prewarm with `preloadQueries`, check existence, or compute route-owned metadata. Refresh the router only when that metadata must be computed again. Example: [project detail](../../packages/app-ui/src/routes/_authenticated/_workspace/$workspaceSlug/_app/projects/$projectId/index.tsx).
- An atom holds data. A component reads display settings, such as the Workspace currency, from their own atom.
- Every RPC query stays cached for 30 seconds after its last reader goes ([rpc.ts](../../packages/app-ui/src/atoms/rpc.ts)). The registry's [default idle TTL](../../packages/app-ui/src/atoms/registry.ts) is shorter than a slow route code download, so without it a component fetches again what its loader just read. The TTL sits on the RPC source, under `Atom.swr`, so revalidation on mount still runs.
- The Workspace root preloads Projects, Clients and Activities, and keeps them subscribed while the Workspace is open. The Time entries route starts the calendar's load without awaiting it, so the page renders its empty calendar at once. The calendar also loads the weeks before and after the visible ones once those have loaded. Other data loads on demand.

## Composition

Declare `interface <Component>Props` above each component. Do not use inline props shapes or share one interface between components. A component can use a library props type or generic derivation such as `BaseProps<ComponentProps<"div">>` directly. `recount/component-props-interface` enforces this rule.

`@recount/ui` owns generic accessibility, positioning and control anatomy. Features own text, actions and outcomes. A repeated complete product pattern becomes an `App…` component in app-ui. Wrappers keep the props and children of the wrapped primitive through `BaseProps`. `StyleXProps` is the separate styling contract. Use Base UI `render` to substitute an element. When you change interactive rows, verify keyboard, focus and roles.

Compose with children before you add config props. Pass state and handlers as props before you use context. Context is for values that many unrelated descendants read, such as the app host. State lives in the component whose behavior it controls. Name props after state that the caller already has (`isSidebarOpen`), not after layout outcomes. Follow the documented composition of the library. If you do not follow it, say why.

A variant prop such as `size` sets only the look, never which parts show. It has a default only when one option is the clear middle (`md` of `sm`, `md`, `lg`). With two options, every caller names one.

A component that shows one entity takes the whole entity as one prop, such as `workspaceMember`. Do not narrow it with `Pick` or split it into fields. A component that looks up another entity by key takes its id, such as `projectId`. A generic component takes plain values, such as `name` and `imageUrl` on `AppAvatar`. Do not pass a value that the component can derive from its props or from an atom.

One place decides if a component renders. The parent decides which component fits its data, such as one menu for each row kind. The component returns `null` when it has no content to show, such as a menu with no actions. If the layout of the parent depends on the answer, the parent decides with a shared predicate.

A page composes the parts of [app-page.tsx](../../packages/app-ui/src/components/app-page.tsx): `AppPageHeader` for navigation and actions on the entity (archive, delete, create), an optional `AppPageToolbar` row below it for actions on the content (the submit button, a panel toggle), and `AppPageContent`. When a panel sits beside the content, put both in `AppPageBody` and the panel in `AppPanel` ([app-panel.tsx](../../packages/app-ui/src/components/app-panel.tsx)), and open it with `AppPanelToggle`. A page that edits one thing renders as its form, `<form.AppForm><AppPage render={<form.Form />}>`, so the submit button goes in the toolbar.

Effect atom values belong to the registry: remounting does not reset them and idle disposal is not a semantic boundary. Treat form visibility, draft identity and Workspace/day scope as separate lifetimes.

Behavior without UI is a hook. The component that owns the behavior calls it. Use a component that renders nothing only in two cases: the effect needs a provider that the same parent renders, or the effect needs its own lifetime (conditional mounting, a separate Suspense boundary). An example is `DocumentTheme` inside the registry provider of the app.

Styling follows [StyleX](stylex.md): neutral hover and selection surfaces, orange for primary actions and emphasis, status colors always with text.

Create an `Intl` formatter once, not in each call: at module level and exported directly, such as `percentFormat`, or once for each currency in [makeMoneyFormat](../../packages/app-ui/src/lib/money-format.ts).

## Folder structure

- A route file holds only routing: `createFileRoute`, params, `beforeLoad`, the loader and `component: ProjectDetailPage`. The page reads its params with `getRouteApi`. A layout route may define its component inline only while that component just wraps `Outlet`. Anything more goes to the route's `-components/` folder, which holds only the shell that its layout route renders, such as the app sidebar.
- `features/` holds product areas, named as the user sees them in the sidebar and the URL: `time-entries`, `reports`, `projects`, `clients`, `activities`, `spend`, `settings`. Entity areas are plural because the sidebar is; `spend` is singular because the sidebar and the glossary are. Areas outside the sidebar use names that a user knows, such as `auth`, `onboarding`, `invitation`, `support` and `developer-tools`. Do not match a feature to a domain module only because the names are the same.
- `settings/` has one folder for each section, the same as `/settings/<section>`, also for a section with one file. The settings page parts are at the root of `settings/`.
- Put code in the lowest folder that contains all its users. Code for one file stays in that file. Code for one area goes in that area, also a generic helper with one user, such as `slugify` in `onboarding/`. Code for two or more areas goes in `components/` (React components), `hooks/` (React hooks) or `lib/` (everything without React, such as codecs, parsers and formatters). `runtime/`, `sync/` and `host/` keep their own hooks.
- An area owns the views of its entity, such as `spend/` for the Spends table that the project page also shows. Another area imports them from the top level of the owning area, never from its subfolders. Only routes import routes, shared folders never import features, and only `atoms/`, `sync/` and `runtime/` reach the RPC client and reactivity keys. (lint: `recount/import-ownership`) `components/` holds patterns and library adapters that no single area owns, such as `AppTable` and `ColorDot`.
- A dialog mounts in the page that holds its triggers. It mounts in the Workspace layout only when it navigates away from the page that opens it, or when two areas open it.
- `atoms/` holds state that more than one area reads: server queries and mutations (one file for each kind of data), the session, the clock and device settings. The screens that read data change frequently, but the data does not. A feature keeps its own screen state, such as `calendar-state.ts`. At the local-first cut, `atoms/` merges with `sync/`.
- Name files for what they are: `projects-page.tsx`, `project-detail-page.tsx`, `projects-table.tsx`, `create-project-dialog.tsx`, `billing-settings-page.tsx`. Make a subfolder for a part of an area with several files, such as `time-entries/calendar/`. Do not make folders for file kinds (`components/`, `hooks/`) in a feature, and do not add `index.ts` barrels (lint: `recount/import-ownership`).
