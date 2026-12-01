# App UI

The browser-safe React application that web and desktop share. Time fields follow [time zones](../../docs/guides/time-zones.md).

- [main.tsx](src/main.tsx) composes the app. [routes](src/routes) own routing and route loading. Pages live in features.
- [features](src/features) own product areas and their pages, such as [Time Entries](src/features/time-entry/time-entries-page.tsx) and its [calendar](src/features/time-entry/calendar/AGENTS.md).
- [atoms](src/atoms) own all server query and mutation state.
- A feature folder or atom file for a capability takes its singular id from domain and runtime-server, such as `features/time-entry` and `atoms/project.ts`. Routes keep plural URL segments.
- [components](src/components) own repeated Recount patterns and library adapters that two or more areas use. Generic primitives go in [ui](../ui/AGENTS.md).
- [host](src/host/index.ts) defines the capabilities that web and desktop implement.

After route changes, run `vp run @recount/app-ui#generate-routes`.

## Forms and sparse updates

Report operation outcomes with `useExitToast`. Do not write an `Exit.match` that only adds toasts.

Build form schemas from canonical entity fields. `useAppForm` is TanStack Form's hook, and every form passes it the same three things: `defaultValues` typed as the schema's `Encoded` side, `validationLogic: revalidateLogic()`, and `validators: { onDynamic: Schema.toStandardSchemaV1(schema) }`. A value converts twice and nowhere else: encode it when it enters `defaultValues` (only a field whose `Encoded` differs needs it, such as `Schema.encodeSync(HourlyRateInput)(rate)`), and decode the whole form once in `onSubmit` with `Schema.decodeEffect(schema)(value)`. TanStack Form validates without replacing state with decoded output, so that decode is the only way to domain values. When you read a field from form state and its control only offers domain values, such as a select or combobox over ids, declare it with `Schema.toType(...)`, so the state already has the domain type. Do not re-brand it with `.make` or decode the single field. A field a person types keeps the entity field or an input codec, because its text is not a domain value until the submit decode. Start from [create-project-dialog.tsx](src/features/project/create-project-dialog.tsx) and [app-form.tsx](src/components/app-form.tsx).

Render a form as `<form.AppForm><form.Form>`. `form.Form` stops the native submit, keeps it from reaching a form it renders inside, and calls `form.handleSubmit`, and `form.AppForm` gives `form.Form` and `form.SubmitButton` the form, so put it around both. When a submit button sits outside the form element, put `form.AppForm` around both and point the button at the form with `form={formId}`.

For updates, validate all editable values. Then [changedValues](src/utils/changed-values.ts) makes a sparse Patch:

- An omitted field is unchanged.
- An explicit `null` or `false` is intent.
- A field that changed and then changed back is not in the Patch.

It compares own fields with Effect equality. It is not a deep diff or a conflict detector. If you add autosave or live refresh, decide the editing baseline. Move it forward after success, keep edits after failure, and handle edits made during a save.

Controls convert between widget values and form input. An option value is an id or plain data, such as a `SpendTarget`. `AppCombobox` matches it with Effect equality. An option value can also be an Effect value when the control needs more than an identity, and then the control compares options with its `Equivalence` (`isItemEqualToValue`). For example, the time picker uses `DateTime.Zoned`, because its labels need the zone, and the form field stores the `DateTime.Utc` instant. Clearing a nullable selection is not the same as selecting a distinct item.

## Query state and routes

[atoms/rpc.ts](src/atoms/rpc.ts) and [atoms/workspace-rpc.ts](src/atoms/workspace-rpc.ts) supply Workspace transport context: an atom defined with `workspaceQuery` or `workspaceMutation` takes the Workspace as its key and sends it as the header, and a component reads it through `useWorkspaceAtom…`, so neither spells the header. The RPC client decodes each response with its protocol schema, which is built from domain schemas, so an atom adds no schema or type. A component names a response by the type protocol exports with its schema, such as `ProjectView`, or by the domain entity the response reuses.

[runtime.ts](src/runtime/runtime.ts) builds the shared app layer once. `appRuntime` runs it for screens and loaders, and `appAtomRuntime` runs it for atoms: write `appAtomRuntime.atom(...)` or `appAtomRuntime.fn(...)`, and do not build an atom runtime in an atom file. Both build in one memo map, so they share each service instance. Local settings use `localStorageAtomRuntime` so browser storage access only affects those settings.

- Query atoms yield `AsyncResult`. Render them with [QueryResult](src/components/query-result.tsx), or with `useWorkspaceAtomSuspense` where a loader already loaded the data. Both keep the last value when a refresh fails, and show Reload only when there is no value. Do not fall back to an empty array. It hides failures.
- Every user-visible failure goes through [failureMessage](src/lib/failure-message.ts). Its map is partial and keyed by the errors the RPC declares, so a stale or misspelled key fails to compile.
- Queries revalidate on mount or window focus when they are older than ten seconds ([with-revalidation.ts](src/atoms/with-revalidation.ts)). A write to Workspace data is a Command: `const { mutate, isPending } = useMutate()` ([use-mutate.ts](src/command/use-mutate.ts)), destructured with only the names you use (`recount/use-mutate-destructured`), then `mutate(XCommand.make(...))`, or `mutate([...])` with the Sync Commands of one save, which apply all or none. It returns an `Exit` with the Command's result, or a tuple of the results for a save, and fails with the failure of the Command that stopped it. For a Sync Command that result is the server's answer. Do not make what the screen shows wait for it: Sync Commands will later apply optimistically on the client, before the server answers. After each write, all mounted queries of the Workspace refresh, because the server decides which tables a Command changes ([write path](../../docs/architecture.md#write-path)). The [AtomRpcClient](src/runtime/atom-rpc-client.ts) of `rpcQuery` and `rpcMutation` leaves out `sync/push` and every Action RPC, so an atom sends one only through `CommandClient`. A plain RPC that writes stays an atom built with `rpcMutation` and the RPC tag: a write that runs for a User alone, such as `workspace/create`, or a Workspace RPC that changes no Workspace data, such as `support/send-message`. It names the [reactivity keys](src/atoms/reactivity-keys.ts) it invalidates, and `rpcMutation` sends it again only after `WorkspaceBusyError`. Writes do not patch cached queries.
- Components subscribe to query atoms for changing data. Loaders prewarm with `preloadQueries`, check existence, or compute route-owned metadata. Refresh the router only when that metadata must be computed again. Example: [project detail](src/routes/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/$projectId/index.tsx).
- An atom holds data. A component reads display settings, such as the Workspace currency, from their own atom.
- Every RPC query stays cached for 30 seconds after its last reader goes ([rpc.ts](src/atoms/rpc.ts)). The registry's [default idle TTL](src/atoms/app-atom-registry.ts) is shorter than a slow route code download, so without it a component fetches again what its loader just read. The TTL sits under `Atom.swr`, so revalidation on mount still runs. Equal payloads and options are the same atom.
- The Workspace root preloads Projects, Clients and Activities, and keeps them subscribed while the Workspace is open. The Time entries route starts the calendar's load without awaiting it, so the page renders its empty calendar at once. The calendar also loads the weeks before and after the visible ones once those have loaded. Other data loads on demand.

## Composition

`@recount/ui` owns generic accessibility, positioning and control anatomy. Features own text, actions and outcomes. A repeated complete product pattern becomes an `App…` component in app-ui. Wrappers keep the props and children of the wrapped primitive through `BaseProps`. `StyleXProps` is the separate styling contract. Use Base UI `render` to substitute an element. When you change interactive rows, verify keyboard, focus and roles.

Compose with children before you add config props. Pass state and handlers as props before you use context. Context is for values that many unrelated descendants read, such as the app host. State lives in the component whose behavior it controls. Name props after state that the caller already has (`isSidebarOpen`), not after layout outcomes. Follow the documented composition of the library. If you do not follow it, say why.

A variant prop such as `size` sets only the look, never which parts show. It has a default only when one option is the clear middle (`md` of `sm`, `md`, `lg`). With two options, every caller names one.

A component that shows one entity takes the whole entity as one prop, such as `workspaceMember`. Do not narrow it with `Pick` or split it into fields. A component that looks up another entity by key takes its id, such as `projectId`. A generic component takes plain values, such as `name` and `imageUrl` on `AppAvatar`. Do not pass a value that the component can derive from its props or from an atom.

One place decides if a component renders. The parent decides which component fits its data, such as one menu for each row kind. The component returns `null` when it has no content to show, such as a menu with no actions. If the layout of the parent depends on the answer, the parent decides with a shared predicate.

A page composes the parts of [app-page.tsx](src/components/app-page.tsx): `AppPageHeader` for navigation and actions on the entity (archive, delete, create), an optional `AppPageToolbar` row below it for actions on the content (the submit button, a panel toggle), and `AppPageContent`. When a panel sits beside the content, put both in `AppPageBody` and the panel in `AppPanel` ([app-panel.tsx](src/components/app-panel.tsx)), and open it with `AppPanelToggle`. A page that edits one thing renders as its form, `<form.AppForm><AppPage render={<form.Form />}>`, so the submit button goes in the toolbar. A list page is [projects-page.tsx](src/features/project/projects-page.tsx) with [projects-table.tsx](src/features/project/projects-table.tsx), and a destructive action is [delete-project-dialog.tsx](src/features/project/delete-project-dialog.tsx).

Effect atom values belong to the registry: remounting does not reset them and idle disposal is not a semantic boundary. Treat form visibility, draft identity and Workspace/day scope as separate lifetimes.

Behavior without UI is a hook. The component that owns the behavior calls it. Use a component that renders nothing only in two cases: the effect needs a provider that the same parent renders, or the effect needs its own lifetime (conditional mounting, a separate Suspense boundary). An example is `DocumentTheme` inside the registry provider of the app.

Styling follows [StyleX](#stylex): neutral hover and selection surfaces, orange for primary actions and emphasis, status colors always with text.

Create an `Intl` formatter once, not in each call: at module level and exported directly, such as `percentFormat`, or once for each currency in [makeMoneyFormat](src/lib/make-money-format.ts).

## Folder structure

- Routes are plain TanStack file routes: the folder path is the route id. A route file holds only routing: `createFileRoute`, params, `beforeLoad`, the loader and `component: ProjectDetailPage`. The page reads its params with `getRouteApi`. A layout route may compose its shell inline: JSX around `Outlet`, plus the state that shell owns, such as the sidebar toggle. Hooks that load data or start side effects, and mounted dialogs, go in a component in the route's `-components/` folder, such as [workspace-layout.tsx](src/routes/_authenticated/_profileComplete/_workspace/$workspaceSlug/-components/workspace-layout.tsx). `-components/` holds only what its layout route renders.
- `features/` holds product areas. An area for one capability takes its singular id (see above): `time-entry`, `project`, `client`, `activity`, `spend`, `workspace-invitation`. Other areas use names that a user knows, such as `reports`, `settings`, `auth`, `onboarding`, `support` and `developer-tools`.
- `settings/` has one folder for each section, the same as `/settings/<section>`, also for a section with one file. The settings page parts are at the root of `settings/`.
- Put code in the lowest folder that contains all its users. Code for one file stays in that file. Code for one area goes in that area. A helper that imports nothing from Recount goes in `utils/`, also with one user, such as `slugify`. Other code for two or more areas goes in `components/` (React components), `hooks/` (React hooks) or `lib/` (code without React that uses Recount types, such as formatters and codecs). `runtime/`, `command/` and `host/` keep their own hooks.
- An area owns the views of its entity, such as `spend/` for the Spends table that the project page also shows. Another area imports them from the top level of the owning area, never from its subfolders, and only along an edge listed in `appUiAreaImports` in [import-ownership](../../tools/oxlint/recount/rules/import-ownership.ts). Only routes import routes, shared folders never import features, and only `atoms/`, `command/` and `runtime/` reach the RPC client and reactivity keys. Outside `command/`, code imports only `use-mutate.ts` and `command-client.ts` from it, except `runtime.ts`, which wires the app layer. `components/` holds patterns and library adapters that no single area owns, such as `AppTable` and `ColorDot`.
- A dialog mounts in the page that holds its triggers. It mounts in the Workspace layout only when it navigates away from the page that opens it, or when two areas open it.
- `atoms/` holds all server state, as queries and mutations with one file for each kind of data, plus state that more than one area reads: the session, the clock and device settings. The screens that read data change frequently, but the data does not. A feature keeps its own screen state, such as `calendar-state.ts`. At the local-first cut, `atoms/` merges with `command/`.
- Name files for what they are: `projects-page.tsx`, `project-detail-page.tsx`, `projects-table.tsx`, `create-project-dialog.tsx`, `billing-settings-page.tsx`. A file with one export is named after it, such as `get-calendar-lanes.ts` for `getCalendarLanes`, or after the type it builds, such as `calendar-gesture.ts` for `startCalendarGesture` and `CalendarGesture`. A file with several exports is named for the concept they share, such as `date-time.ts`. Files in `hooks/` are `use-….ts` and export only hooks. `atoms/` files are named by data kind instead, so the next query lands beside the first. The lint rule `recount/file-name-matches-export` checks this. Make a subfolder for a part of an area with several files, such as `time-entry/calendar/`. Do not make folders for file kinds (`components/`, `hooks/`) in a feature, and do not add `index.ts` barrels.
- Name identifiers by kind. A server atom is its RPC verb and noun plus `Query` or `Mutation`: `get` for one item, `list` for a collection, such as `listProjectsQuery`. A read that runs once on a press and must not be cached, such as one that carries credentials the person typed, ends in `Request`, such as `previewImportRequest`. Local state ends in `Atom`, and a boolean atom starts with `is`, such as `isSidebarOpenAtom`. A form schema is `<Verb><Entity>Form`, such as `UpdateWorkspaceForm`. An exported component carries its area's noun, such as `ImportClientsStep`, so names stay unique as areas grow. A running operation is `isPending`. While a write runs, disable only the control that started it, and only when a second press would do harm: a duplicate create, a second delete or Import, or a save of a whole object from a stale copy. Other rows and independent actions stay usable. Disable Back or Cancel when leaving the current step would let a pending result advance the flow or allow a duplicate submission.

## StyleX

For StyleX work, follow the [official Style Authoring Guide](https://stylexjs.com/docs/llm-resources#style-authoring-guide).

- Name a style for its element, then its state: `indicator`, `indicatorOverspent`, `remainingOverspent`.
- Write each color token as a `light-dark(light, dark)` pair. Dark mode is the `color-scheme` on `<html>`, not a theme class. Thus the page has the correct colors before React mounts.

### Motion

- Use `$duration` and `$easing` from `@recount/ui/tokens.stylex` for each CSS transition.
- Use `motionTransitions` from `@recount/ui/motion` for `motion` animations.
- Animate state changes (hover, color, size) with StyleX transitions. Use the `motion` package only for elements that mount or unmount, or that need springs, gestures, or layout animation.
- Reduced motion is handled globally: a rule in [index.css](src/index.css) covers CSS transitions and animations, and `MotionConfig` in [main.tsx](src/main.tsx) covers `motion`. Components need no check of their own.
