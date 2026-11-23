# App UI

The browser-safe React application that web and desktop share. Time fields follow [time zones](../../docs/guides/time-zones.md).

- [main.tsx](src/main.tsx) composes the app. [routes](src/routes) own routing and route loading. Pages live in features.
- [features](src/features) own product areas and their pages, such as [Time Entries](src/features/time-entry/time-entries-page.tsx) and its [calendar](src/features/time-entry/calendar/AGENTS.md).
- [atoms](src/atoms) are the client's data access, one file for each data kind: query atoms and Effect functions for server writes.
- A feature folder or atom file for a capability takes its singular id from domain and runtime-server, such as `features/time-entry` and `atoms/project.ts`. Routes keep plural URL segments.
- [components](src/components) own repeated Recount patterns and library adapters that two or more areas use. Generic primitives go in [ui](../ui/AGENTS.md).
- [host](src/host/index.ts) defines the capabilities that web and desktop implement.

After route changes, run `vp run @recount/app-ui#generate-routes`.

## Forms and sparse updates

Report operation outcomes with `useExitToast` in a component, or with `toastExit` in an action. Both build the toast with [exitToast](src/lib/exit-toast.ts). Do not write an `Exit.match` that only adds toasts (`recount/no-exit-match-toast`).

Build form schemas from canonical entity fields. `useAppForm` is TanStack Form's hook, and every form passes it the same three things: `defaultValues` typed as the schema's `Encoded` side, `validationLogic: revalidateLogic()`, and `validators: { onDynamic: Schema.toStandardSchemaV1(schema) }`. A value converts twice and nowhere else: encode it when it enters `defaultValues` (only a field whose `Encoded` differs needs it, such as `Schema.encodeSync(HourlyRateInput)(rate)`), and decode the whole form once in `onSubmit` with `decodeForm(schema, value)` from [app-form.tsx](src/components/app-form.tsx). The form's validators already checked the value, so a decode failure is a defect. TanStack Form validates without replacing state with decoded output, so that decode is the only way to domain values. When you read a field from form state and its control only offers domain values, such as a select or combobox over ids, declare it with `Schema.toType(...)`, so the state already has the domain type. Do not re-brand it with `.make` or decode the single field. A field a person types keeps the entity field or an input codec, because its text is not a domain value until the submit decode. Pending is `form.state.isSubmitting`, and the form owns its submit: an action only opens it. `form.Form` drops a submit that arrives during a submit, because TanStack Form runs `onSubmit` again for it. `form.SubmitButton` shows the submit with `aria-busy` and stays enabled. Start from [create-project-dialog.tsx](src/features/project/create-project-dialog.tsx) and [app-form.tsx](src/components/app-form.tsx).

Render a form as `<form.AppForm><form.Form>`. `form.Form` stops the native submit, keeps it from reaching a form it renders inside, and calls `form.handleSubmit`, and `form.AppForm` gives `form.Form` and `form.SubmitButton` the form, so put it around both. When a submit button sits outside the form element, put `form.AppForm` around both and point the button at the form with `form={formId}`.

For updates, validate all editable values. Then [changedValues](src/utils/changed-values.ts) makes a sparse Patch:

- An omitted field is unchanged.
- An explicit `null` or `false` is intent.
- A field that changed and then changed back is not in the Patch.

It compares own fields with Effect equality. It is not a deep diff or a conflict detector. If you add autosave or live refresh, decide the editing baseline. Move it forward after success, keep edits after failure, and handle edits made during a save.

Controls convert between widget values and form input. An option value is an id or plain data, such as a `SpendTarget`. `AppCombobox` matches it with Effect equality. An option value can also be an Effect value when the control needs more than an identity, and then the control compares options with its `Equivalence` (`isItemEqualToValue`). For example, the time picker uses `DateTime.Zoned`, because its labels need the zone, and the form field stores the `DateTime.Utc` instant. Clearing a nullable selection is not the same as selecting a distinct item.

## Query state and routes

[atoms/rpc.ts](src/atoms/rpc.ts) and [atoms/workspace-rpc.ts](src/atoms/workspace-rpc.ts) supply Workspace transport context. The RPC client decodes each response with its protocol schema, which is built from domain schemas, so an atom adds no schema or type. A component names a response by the type protocol exports with its schema, such as `ProjectView`, or by the domain entity the response reuses.

- Query atoms yield `AsyncResult`. Read them with `useWorkspaceAtomSuspense` or `useQuerySuspense` by default: they return a plain value, and the route preloads it. Use [QueryResult](src/components/query-result.tsx) only where the page designs its own pending view, such as the calendar, or where nothing preloads the query. `QueryResult` takes the query atom. Both keep the last value when a refresh fails. With no value, `QueryResult` shows the failure and Try again, which refreshes the atom in place; only the route error page reloads the window. Do not fall back to an empty array. It hides failures.
- Every user-visible failure goes through [failureMessage](src/lib/failure-message.ts). Its map is partial and keyed by the errors the RPC declares, so a stale or misspelled key fails to compile. Formatters are pure and never report. A failure is reported once, where it is produced: [runEffect](src/runtime/run-effect.ts) and `useRunAction` report a run's unexpected failure, `QueryResult` reports the query failure it shows, and the router reports a route failure. `reportUnexpectedFailure` sends only defects and contract breaks (`isUnexpectedFailure`), not the errors an RPC declares.
- Queries revalidate on mount or window focus when they are older than ten seconds ([with-revalidation.ts](src/atoms/with-revalidation.ts)). Writes to Workspace data push their Commands with `pushCommands` in an action, or with [usePushCommands](src/sync/use-push-commands.ts) in a component ([command-outbox.ts](src/sync/command-outbox.ts)). An accepted push refreshes all mounted queries of the Workspace, because the server decides which tables a Command changes. Server-only mutations (imports, invitations, support) invalidate [reactivity keys](src/atoms/reactivity-keys.ts), scoped by Workspace and data kind. A server mutation is one declaration, the way a query is: `workspaceMutation(tag, { reactivityKeys })` from [workspace-rpc.ts](src/atoms/workspace-rpc.ts) returns an Effect function of the RPC's own payload. It reads the Workspace from `CurrentWorkspace`, sets the Workspace header and invalidates the keys. `rpcMutation(tag, { reactivityKeys })` from [rpc.ts](src/atoms/rpc.ts) is the same outside a Workspace. Only a write with several steps, such as `uploadAvatarMutation`, is a hand-written `Effect.fn`. Writes do not patch cached queries. At the local-first cut, the outbox becomes the only code that writes rows.
- Components subscribe to query atoms for changing data. A loader preloads or guards. `preloadQueries` resolves at once on a cached value, even one that is revalidating, and ignores failures, so a stale or failed side query never blocks or fails the route: the page shows the failure. A guard, such as `requireWorkspacePermission`, the Workspace lookup or an existence check, waits for a fresh value and fails the route. Loaders also compute route-owned metadata. Refresh the router only when that metadata must be computed again. Example: [project detail](src/routes/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/$projectId/index.tsx).
- An atom holds data. A component reads display settings, such as the Workspace currency, from their own atom.
- Every RPC query stays cached for 30 seconds after its last reader goes ([rpc.ts](src/atoms/rpc.ts)). The registry's [default idle TTL](src/atoms/app-atom-registry.ts) is shorter than a slow route code download, so without it a component fetches again what its loader just read. The TTL sits on the RPC source, under `Atom.swr`, so revalidation on mount still runs. An atom whose value must outlive its readers says so where it is defined: `Atom.keepAlive` for the session, or `Atom.setIdleTTL` for a while (`recount/atom-lifetime`).
- The Workspace root preloads Projects, Clients and Activities, and keeps them subscribed while the Workspace is open. The Time entries route starts the calendar's load without awaiting it, so the page renders its empty calendar at once. The calendar also loads the weeks before and after the visible ones once those have loaded. Other data loads on demand.

## Composition

`@recount/ui` owns generic accessibility, positioning and control anatomy. Features own text, actions and outcomes. A repeated complete product pattern becomes an `App…` component in app-ui. Wrappers keep the props and children of the wrapped primitive through `BaseProps`. `StyleXProps` is the separate styling contract. Use Base UI `render` to substitute an element. When you change interactive rows, verify keyboard, focus and roles.

Compose with children before you add config props. Pass state and handlers as props before you use context. Context is for values that many unrelated descendants read, such as the app host. State lives in the component whose behavior it controls. Name props after state that the caller already has (`isSidebarOpen`), not after layout outcomes. Follow the documented composition of the library. If you do not follow it, say why.

A variant prop such as `size` sets only the look, never which parts show. It has a default only when one option is the clear middle (`md` of `sm`, `md`, `lg`). With two options, every caller names one.

A component that shows one entity takes the whole entity as one prop, such as `workspaceMember`. Do not narrow it with `Pick` or split it into fields. A component that looks up another entity by key takes its id, such as `projectId`. A generic component takes plain values, such as `name` and `imageUrl` on `AppAvatar`. Do not pass a value that the component can derive from its props or from an atom.

One place decides if a component renders. The parent decides which component fits its data, such as one menu for each row kind. The component returns `null` when it has no content to show, such as a menu with no actions. If the layout of the parent depends on the answer, the parent decides with a shared predicate.

A page composes the parts of [app-page.tsx](src/components/app-page.tsx): `AppPageHeader` for navigation and actions on the entity (archive, delete, create), an optional `AppPageToolbar` row below it for actions on the content (the submit button, a panel toggle), and `AppPageContent`. When a panel sits beside the content, put both in `AppPageBody` and the panel in `AppPanel` ([app-panel.tsx](src/components/app-panel.tsx)), and open it with `AppPanelToggle`. A page that edits one thing renders as its form, `<form.AppForm><AppPage render={<form.Form />}>`, so the submit button goes in the toolbar. A list page is [projects-page.tsx](src/features/project/projects-page.tsx) with [projects-table.tsx](src/features/project/projects-table.tsx), and a destructive action is `deleteProjectAction` in [project-actions.ts](src/features/project/project-actions.ts).

Effect atom values belong to the registry: remounting does not reset them and idle disposal is not a semantic boundary. Treat form visibility, draft identity and Workspace/day scope as separate lifetimes.

Behavior without UI is a hook. The component that owns the behavior calls it. Use a component that renders nothing only in two cases: the effect needs a provider that the same parent renders, or the effect needs its own lifetime (conditional mounting, a separate Suspense boundary). An example is `DocumentTheme` inside the registry provider of the app.

Styling follows [StyleX](#stylex): neutral hover and selection surfaces, orange for primary actions and emphasis, status colors always with text.

Create an `Intl` formatter once, not in each call: at module level and exported directly, such as `percentFormat`, or once for each currency in [makeMoneyFormat](src/lib/make-money-format.ts).

## Actions

A verb a person runs on a record, such as Archive on a Project, is an action: `defineAction<Subject>` in `features/<area>/<entity>-actions.ts`, next to the area's dialogs. Start from [project-actions.ts](src/features/project/project-actions.ts). Its `id` is `<entity>.<verb>`, such as `project.delete`, and it is bound to a const named `<verb><Entity>Action`, such as `deleteProjectAction` (`recount/action-id-matches-binding`). Its `label` holds two required copies: `short`, such as "Delete", and `full`, which names the record kind, such as "Delete project". A surface that shows the record beside the control reads `short` (`ActionButton`, `ActionMenuItems`). Every other surface reads `full`, such as the command menu, which lists actions away from their record. When both copies are the same, such as "New project", write it twice.

- `isAvailable` decides who sees it. Derive it from the Command with `mayRunCommand(self.role, Command)`, or from a domain predicate such as `canSuspendWorkspaceMember`, never from a permission name written again. A server mutation whose Command lives only in runtime-server uses `hasPermission` with the permission that Command names, until the Command moves somewhere the UI can import. `isAvailable` receives the record and the viewer (`self`, `workspace`) only. It runs during render, so it starts no work.
- `run` holds the whole verb: the write and its toast. Write it as a generator method, `*run(project, { workspace }) { … }`, and `defineAction` makes the Effect, so its parameters take their types from `Subject` and a pipe does not compile. Take the write's outcome with `Effect.exit` and pass that exit to `toastExit`, so its error type is `never`. It gets the record and the viewer. Data comes in as an argument, and every capability is a service from [action-services.ts](src/runtime/action-services.ts): `pushCommands`, `navigate`, `confirm`, or an Effect function from `atoms/` for a server mutation. An action that only opens a dialog yields one `Effect.sync`.
- A destructive action asks first: `yield* confirm(question)` returns whether the person confirmed, `run` returns when they did not, and then writes like any other action. The [shared confirm dialog](src/components/confirm-dialog.tsx) is an `AlertDialog` that a click outside does not close, with a destructive confirm button. It closes on the answer, so a failed write shows as the action's failure toast. `ConfirmDialogProvider` wraps the Workspace layout, so `useRunAction` works only below it.
- A surface runs an action with [useRunAction](src/hooks/use-run-action.ts) and the action's `id`, on the app runtime. Thus a run does not stop when its menu closes or its page unmounts, and two runs do not interrupt each other. The runner names the action in its span and logs, and shows a toast for a defect. Do not run an action through an atom.
- A surface shows no pending state.
- A Workspace write never takes the Workspace id. `pushCommands`, every `workspaceMutation` and `uploadAvatarMutation` read it from the [CurrentWorkspace](src/runtime/current-workspace.ts) service. `useRunAction` provides it for each run, and [useRunWorkspaceEffect](src/hooks/use-run-workspace-effect.ts) does for a form or a button, both with the id of the render that started the run. A run thus keeps its Workspace when the person opens another one while it is in flight. Never make it a Layer or a value read when the write goes out. `runEffect` does not provide it, so a Workspace write through `runEffect` does not compile. A write outside a Workspace is an `rpcMutation` and runs with `runEffect`. A run reads `viewer.workspace` only for what it shows or links to, such as its name or slug.
- `ActionServices` is the closed list of services that `run` may use. It lists only capabilities that actions of any area use: the outbox, the RPC client, reactivity, the current Workspace, navigation, toasts and confirm. A new entry needs a second area that uses it. A capability without React (clipboard, download, analytics) is a Layer in `appRuntimeLayer`. One that needs React (router, toast manager, the confirm dialog, `useAppHost`) is provided in `useRunAction`. Nowhere else. A service of one area is not in the list: the area's Effect function provides its own Layer with `Effect.provide`. That Layer is built for each run, so a service with state goes in `appRuntimeLayer`.
- `<entity>Actions` is every action on one record of that entity, in display order, typed `ReadonlyArray<Action<Entity>>`, such as `projectActions`. A surface that needs a subset defines its own module-level list.
- An action on nothing leaves `Subject` out, so its subject is `undefined`, and its button passes `subject={undefined}`. A list that mixes actions holds `Action<undefined>`: an action on nothing goes in as it is, and `bindAction` fixes the subject of any other. A subject that may be unset, such as the target of `addSpendAction`, is part of the action's own type and uses `null`.
- An action carries no group, section or order. Actions that belong together are a module-level list with a name, such as `projectDangerActions`, and `<entity>Actions` spreads those lists in display order. The surface composes the separator, the submenu or the heading where it renders them.
- Surfaces render the definition: [ActionMenu](src/components/action-menu.tsx) for a row, [ActionButton](src/components/action-button.tsx) for one verb. A page header maps its list to `ActionButton`s and picks the variant. A menu with other items composes [RowMenu](src/components/row-menu.tsx) and `ActionMenuItems` and decides itself when it is empty. `ActionButton` takes every `Button` prop except `children` and `onClick`. Each hides an action that is not available, and `ActionMenu` renders nothing when none is.
- A detail page calls [useActionScope](src/hooks/use-action-scope.ts) with the entity's id, its name as the heading, a module-level action list and the entity, so the [command menu](src/features/command-menu/command-menu.tsx) lists the entity's actions and their shortcuts work. Never pass a value made during render.
- Form submits, field controls and editor state (close a panel, dismiss a draft) stay where they are. They are not verbs on a record.

Keyboard shortcuts use `@tanstack/react-hotkeys`, never a `keydown` listener. The command menu registers the shortcut of every action it lists, so the menu always prints the keys that work, and a shortcut does nothing while a text field has focus. An open dialog suspends every shortcut: `DialogContent` holds an exclusive hotkey scope. A page has one action scope. Page shortcuts start with `G`, and an action's `hotkey` never does. The sidebars and the menu's Go to group read the same typed workspace and settings pages from [use-workspace-pages.ts](src/hooks/use-workspace-pages.ts), and each page names the permission its route guard asks for.

## The atom seam

The query cache is the part of this app most likely to change, so it stays behind a small seam.

- Features read data only through `useWorkspaceAtomSuspense`, `useQuerySuspense`, `useAtomValue` and `QueryResult`, and write only through `usePushCommands`, `useRunAction` and Effect functions from `atoms/` run with `useRunWorkspaceEffect` or `runEffect`.
- `Atom`, `AsyncResult` and `AtomRegistry` from `effect/reactivity`, `appRuntime` and `appAtomRegistry` are imported only in `atoms/`, `sync/`, `runtime/`, `hooks/`, routes, `main.tsx`, `components/query-result.tsx`, and a feature's `*-state.ts` or `*-query.ts`. `recount/import-ownership` enforces it with `appUiSealedSeamAllowlist`, the files that reached past the seam when it was sealed. Take a file off the list when it stops; never add one.
- Atoms are defined at module level in those files, never in a `.tsx` file (`recount/no-atom-in-component`).
- Only `runtime/` reads [env.ts](src/env.ts).
- `effect` and `@effect/atom-react` are pinned together in the root catalog. Upgrade them in one change and run `tests/atoms/` as the contract tests.

UI state has four homes, picked by its lifetime. State of one component is `useState`. State worth a link (filters, the selected tab, an open record) is a router search param with `validateSearch`. A device preference is `Atom.kvs` in [device-settings.ts](src/atoms/device-settings.ts). State that distant components of one feature share is an atom in `<feature>-state.ts`, with its lifetime stated.

A feature reads another kind's data only through `atoms/`, never through another feature's hooks or state. Join data in a derived atom or in a selector function over plain arrays, not in a component that calls five hooks. A server join beats a client join for anything list-sized.

Errors have one vocabulary. A write's `Exit` goes to `exitToast` (`recount/no-exit-match-toast`). A query failure goes to `QueryResult` or the route's error boundary. A defect is reported where it is produced.

Library idioms not used here, although the library offers them: mutation atoms (`AtomRpc.mutation`, `useAtomSet` with `mode: "promise"`), because a server write is an Effect function; `Atom.optimistic` and `registry.set` on a query atom (optimism belongs to the outbox), and `Atom.searchParam` (the router owns search params).

Start from one example of each kind:

- a query: `listProjectsQuery` in [atoms/project.ts](src/atoms/project.ts);
- a server write: `applyIntegrationImportMutation` in [atoms/import.ts](src/atoms/import.ts), run by [integration-import-button.tsx](src/features/settings/integrations/integration-import-button.tsx);
- a form: [create-project-dialog.tsx](src/features/project/create-project-dialog.tsx);
- a page: [projects-page.tsx](src/features/project/projects-page.tsx);
- an action: [project-actions.ts](src/features/project/project-actions.ts);
- a state file: [calendar-state.ts](src/features/time-entry/calendar-state.ts).

### Budgets

Numbers to hold, checked when one regresses: at most 3 RPCs for one write; at most 1 render of a row for one write; at most 4 subscribing hooks in a row at rest; a list over 200 rows is virtualized; a route chunk is at most 150 kB gzip. React Scan is wired for local checks.

### At their trigger

These wait for the event that names them. Do them then, not before.

- Narrow invalidation: when push-to-settled p95 passes 500 ms, or a page mounts more than 12 queries, `Applied` carries the data kinds it changed, and later the rows. This is the first step of the row feed.
- Page query lists: when a second page reads data its loader missed, or at about 40 routes, a page exports the queries it reads on first render, such as `projectDetailQueries(workspaceId, params)`, and its route preloads that list.
- Region boundaries: when a page has two regions that load apart, each panel, dialog body or card gets an error boundary whose Retry refreshes the atom. `AppPanel` and `DialogContent` include it, so features get it by composition.
- Optimism: at the local-first cut, optimistic rows live in the outbox overlay and nowhere else. Until then a draft or preview that the editor owns covers the gap.
- Selector atoms keyed by id, such as `projectByIdQuery`: when a list passes about 500 rows, or a row reads a whole list to find one item.
- `atoms/` splits by capability into the feature that owns the data kind at about 40 files, with `appUiAreaImports` as the gate.
- Component tests render under `RegistryContext.Provider` with `AtomRegistry.make({ initialValues })` when the first wiring bug escapes (see [testing](../../docs/guides/testing.md)).

## Folder structure

- Routes are plain TanStack file routes: the folder path is the route id. A route file holds only routing: `createFileRoute`, params, `beforeLoad`, the loader and `component: ProjectDetailPage`. The page reads its params with `getRouteApi`. A layout route may compose its shell inline: JSX around `Outlet`, plus the state that shell owns, such as the sidebar toggle. Hooks that load data or start side effects, and mounted dialogs, go in a component in the route's `-components/` folder, such as [workspace-layout.tsx](src/routes/_authenticated/_profileComplete/_workspace/$workspaceSlug/-components/workspace-layout.tsx). `-components/` holds only what its layout route renders.
- `features/` holds product areas. An area for one capability takes its singular id (see above): `time-entry`, `project`, `client`, `activity`, `spend`, `workspace-invitation`. Other areas use names that a user knows, such as `reports`, `settings`, `auth`, `onboarding`, `support` and `developer-tools`.
- `settings/` has one folder for each section, the same as `/settings/<section>`, also for a section with one file. The settings page parts are at the root of `settings/`.
- Put code in the lowest folder that contains all its users. Code for one file stays in that file. Code for one area goes in that area. A helper that imports nothing from Recount goes in `utils/`, also with one user, such as `slugify`. Other code for two or more areas goes in `components/` (React components), `hooks/` (React hooks) or `lib/` (code without React that uses Recount types, such as formatters and codecs). `runtime/`, `sync/` and `host/` keep their own hooks.
- An area owns the views of its entity, such as `spend/` for the Spends table that the project page also shows. Another area imports them from the top level of the owning area, never from its subfolders, and only along an edge listed in `appUiAreaImports` in [import-ownership](../../tools/oxlint/recount/rules/import-ownership.ts). Only routes import routes, shared folders never import features, and only `atoms/`, `sync/` and `runtime/` reach the RPC client and reactivity keys. `components/` holds patterns and library adapters that no single area owns, such as `AppTable` and `ColorDot`.
- A dialog mounts in the page that holds its triggers. It mounts in the Workspace layout only when it navigates away from the page that opens it, or when two areas open it.
- `atoms/` holds the client's data access, as queries and write functions with one file for each kind of data, plus state that more than one area reads: the session, the clock and device settings. The screens that read data change frequently, but the data does not. A feature keeps its own screen state, such as `calendar-state.ts`. At the local-first cut, `atoms/` merges with `sync/`.
- Name files for what they are: `projects-page.tsx`, `project-detail-page.tsx`, `projects-table.tsx`, `create-project-dialog.tsx`, `billing-settings-page.tsx`. A file with one export is named after it, such as `get-calendar-lanes.ts` for `getCalendarLanes`, or after the type it builds, such as `calendar-gesture.ts` for `startCalendarGesture` and `CalendarGesture`. A file with several exports is named for the concept they share, such as `date-time.ts`. Files in `hooks/` are `use-….ts` and export only hooks. `atoms/` files are named by data kind instead, so the next query lands beside the first. The lint rule `recount/file-name-matches-export` checks this. Make a subfolder for a part of an area with several files, such as `time-entry/calendar/`. Do not make folders for file kinds (`components/`, `hooks/`) in a feature, and do not add `index.ts` barrels.
- Name identifiers by kind. A server query or mutation is its RPC verb and noun plus `Query` or `Mutation`: `get` for one item, `list` for a collection, such as `listProjectsQuery`. A query is an atom. A mutation is an Effect function, such as `suspendWorkspaceMemberMutation`. A component runs a Workspace mutation with `useRunWorkspaceEffect` and any other with [runEffect](src/runtime/run-effect.ts), both on the app runtime, so two runs do not interrupt each other and leaving the page does not stop a write. Local state ends in `Atom`, and a boolean atom starts with `is`, such as `isSidebarOpenAtom`. A form schema is `<Verb><Entity>Form`, such as `UpdateWorkspaceForm`. An exported component carries its area's noun, such as `ImportClientsStep`, so names stay unique as areas grow. A running operation is `isPending`. Pending is derived from the running operation by whoever owns the run. Never set a boolean by hand (`recount/no-pending-state`). A form reads `form.state.isSubmitting`. A button that runs an Effect wraps the run in a React `useTransition` and reads its `isPending`, so each button has its own. A surface that only triggers a run shows none.
- An action writes with `pushCommands([…])` or an Effect function from `atoms/`. A form or a button writes with `usePushCommands()` or an Effect function through `useRunWorkspaceEffect`, or through `runEffect` outside a Workspace. A server mutation is written once, as the Effect function, and every surface runs that one.

## StyleX

For StyleX work, follow the [official Style Authoring Guide](https://stylexjs.com/docs/llm-resources#style-authoring-guide).

- Name a style for its element, then its state: `indicator`, `indicatorOverspent`, `remainingOverspent`.
- Write each color token as a `light-dark(light, dark)` pair. Dark mode is the `color-scheme` on `<html>`, not a theme class. Thus the page has the correct colors before React mounts.

### Motion

- Use `$duration` and `$easing` from `@recount/ui/tokens.stylex` for each CSS transition.
- Use `motionTransitions` from `@recount/ui/motion` for `motion` animations.
- Animate state changes (hover, color, size) with StyleX transitions. Use the `motion` package only for elements that mount or unmount, or that need springs, gestures, or layout animation.
- Reduced motion is handled globally: a rule in [index.css](src/index.css) covers CSS transitions and animations, and `MotionConfig` in [main.tsx](src/main.tsx) covers `motion`. Components need no check of their own.
