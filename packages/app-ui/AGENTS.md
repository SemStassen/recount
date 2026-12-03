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

Report operation outcomes with `withExitToast` from [with-exit-toast.ts](src/runtime/with-exit-toast.ts) in an action's `run`, a form's `onSubmit` or a `useWorkspaceRunner` / `useUserRunner` run (only [email-code-flow.tsx](src/features/auth/email-code-flow.tsx) uses `showExitToast` directly because it inspects the raw `Exit`). `withExitToast` builds the toast with [makeExitToast](src/lib/make-exit-toast.ts) and maps failures to `ToastedFailure`, so downstream steps run only on success while unhandled domain errors still fail to compile. Its `success` is a title, or a function of the result that returns the whole toast when the result sets the text, such as the count of imported projects, or `undefined` when the person sees the result, such as a create dialog that is still open and goes to the new record. A run never adds a toast or navigates around these services: it does not read `Toaster` or the toast manager, and it navigates with `navigateTo`, never with a router `navigate` call. Do not write an `Exit.match` that only adds toasts.

Build form schemas from canonical entity fields. `useWorkspaceForm` / `useUserForm` in [app-form.tsx](src/components/app-form.tsx) takes `{ schema, defaultValues, onSubmit }`: `defaultValues` is typed as the schema's `Encoded` side, validation runs with `revalidateLogic()` and `Schema.toStandardSchemaV1(schema)`, and `onSubmit` receives the schema's decoded `Type` value and returns an Effect whose failures go through `withExitToast(...)`. For a single write, return `withExitToast(...)` directly; for a write with follow-up steps (closing a dialog, tracking analytics, navigating or calling a parent callback), write `onSubmit: Effect.fnUntraced(function* ({ value }) { ... })` inline (React Compiler skips memoizing components that contain `yield`, which is acceptable for form dialogs; hoist to module level only if a hot component needs memoization). In a dialog form, render the form inside `AppDialogContent` so Base UI unmounts and clears it on close, and guard post-submit close or navigation with `useIsMounted()` so an in-flight write cannot close a newer reopened draft. A value converts twice and nowhere else: encode it when it enters `defaultValues` (only a field whose `Encoded` differs needs it, such as `Schema.encodeSync(HourlyRateInput)(rate)`), and `useWorkspaceForm` / `useUserForm` decodes the whole form once before calling `onSubmit`. Because the validators already checked the value, a decode failure is reported as an unexpected failure. When you read a field from form state and its control only offers domain values, such as a select or combobox over ids, declare it with `Schema.toType(...)`, so the state already has the domain type. Do not re-brand it with `.make` or decode the single field. A field a person types keeps the entity field or an input codec, because its text is not a domain value until the submit decode. Pending is `form.state.isSubmitting`, and the form owns its submit: an action only opens it. For a one-button Effect with no form fields (such as accepting an invitation, saving a crop or confirming an import), use `useWorkspaceRunner()` / `useUserRunner()` (or `usePendingRunner(useWorkspaceRunner())` / `usePendingRunner(useUserRunner())` when the component tracks pending state) rather than an empty-schema form. `form.Form` drops a submit that arrives during a submit, because TanStack Form runs `onSubmit` again for it. `form.SubmitButton` shows the submit with `aria-busy` and stays enabled. Start from [create-project-dialog.tsx](src/features/project/create-project-dialog.tsx) and [app-form.tsx](src/components/app-form.tsx).

Render a form as `<form.AppForm><form.Form>`. `form.Form` stops the native submit, keeps it from reaching a form it renders inside, and calls `form.handleSubmit`, and `form.AppForm` gives `form.Form` and `form.SubmitButton` the form, so put it around both. When a submit button sits outside the form element, put `form.AppForm` around both and point the button at the form with `form={formId}`.

For updates, validate all editable values. Then [changedValues](src/utils/changed-values.ts) makes a sparse Patch:

- An omitted field is unchanged.
- An explicit `null` or `false` is intent.
- A field that changed and then changed back is not in the Patch.

It compares own fields with Effect equality. It is not a deep diff or a conflict detector. If you add autosave or live refresh, decide the editing baseline. Move it forward after success, keep edits after failure, and handle edits made during a save.

Controls convert between widget values and form input. An option value is an id or plain data, such as a `SpendTarget`. `AppCombobox` matches it with Effect equality. An option value can also be an Effect value when the control needs more than an identity, and then the control compares options with its `Equivalence` (`isItemEqualToValue`). For example, the time picker uses `DateTime.Zoned`, because its labels need the zone, and the form field stores the `DateTime.Utc` instant. Clearing a nullable selection is not the same as selecting a distinct item.

## Query state and routes

[atoms/rpc.ts](src/atoms/rpc.ts) supplies Workspace transport context: an atom defined with `workspaceQuery` or an Effect function defined with `workspaceRequest` sends the Workspace header, and a component reads a Workspace query through `useWorkspaceQuerySuspense` or `useWorkspaceQueryValue`, so neither spells the header. The RPC client decodes each response with its protocol schema, which is built from domain schemas, so an atom adds no schema or type. A component names a response by the type protocol exports with its schema, such as `ProjectView`, or by the domain entity the response reuses.

[runtime.ts](src/runtime/runtime.ts) builds the shared app layer once. `appRuntime` runs it for screens and loaders, and `appAtomRuntime` runs it for atoms: write `appAtomRuntime.atom(...)` or `appAtomRuntime.fn(...)`, and do not build an atom runtime in an atom file. Both build in one memo map, so they share each service instance. Local settings use `localStorageAtomRuntime` so browser storage access only affects those settings.

- Query atoms yield `AsyncResult`. Read them with `useWorkspaceQuerySuspense` or `useQuerySuspense` by default: they return a plain value, and the route preloads it. Use [QueryResult](src/components/query-result.tsx) only where the page designs its own pending view, such as the calendar, or where nothing preloads the query. `QueryResult` takes the query atom. Both keep the last value when a refresh fails. With no value, `QueryResult` shows the failure and Try again, which refreshes the atom in place; only the route error page reloads the window. Do not fall back to an empty array. It hides failures.
- Every user-visible failure goes through [failureMessage](src/lib/failure-message.ts). Its map is partial and keyed by the errors the RPC declares, so a stale or misspelled key fails to compile. Formatters are pure and never report. A failure is reported once, where it is produced: `withExitToast`, `showExitToast` and the [runner](src/runtime/use-runner.ts) report a run's unexpected or unhandled failure via `reportFailure`, and `QueryResult` and the router report query/route failures via `reportFailureSync`, both using `shouldReportFailure`.
- Queries revalidate on mount or window focus when they are older than ten seconds ([with-revalidation.ts](src/atoms/with-revalidation.ts)). A write to Workspace data is a Command sent with `mutateWorkspace` ([command-client.ts](src/command/command-client.ts)) in an action, a form submit or a `useWorkspaceRunner` / `useUserRunner` run: `mutateWorkspace(XCommand.make(...))`, or `mutateWorkspace([...])` with the Sync Commands of one save, which apply all or none. It returns the Command's result, or a tuple of the results for a save, and fails with the failure of the Command that stopped it. For a Sync Command that result is the server's answer. Do not make what the screen shows wait for it: Sync Commands will later apply optimistically on the client, before the server answers. After each write, all mounted queries of the Workspace refresh, because the server decides which tables a Command changes ([write path](../../docs/architecture.md#write-path)). The [AtomRpcClient](src/runtime/atom-rpc-client.ts) of `userQuery` and `userRequest` leaves out `sync/push` and every Server-only Command RPC, so an atom sends one only through `CommandClient`. A plain RPC that writes is an Effect function built with `userRequest(tag, { reactivityKeys })` (non-Workspace RPCs such as `workspace/create`) or `workspaceRequest(tag, { reactivityKeys })` (Workspace RPCs that change no Workspace data, such as `support/send-message`). It reads `CurrentWorkspace` when Workspace-scoped, invalidates its [reactivity keys](src/atoms/reactivity-keys.ts), and sends again only after `WorkspaceBusyError`. Only a write with several steps, such as `uploadAvatarRequest`, is a hand-written `Effect.fn`. Writes do not patch cached queries.
- Components subscribe to query atoms for changing data. A loader preloads or guards. `preloadQueries` resolves at once on a cached value, even one that is revalidating, and ignores failures, so a stale or failed side query never blocks or fails the route: the page shows the failure. A guard, such as `requireWorkspacePermission`, the Workspace lookup or an existence check, waits for a fresh value and fails the route. Loaders also compute route-owned metadata. Refresh the router only when that metadata must be computed again. Example: [project detail](src/routes/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/projects/$projectId/index.tsx).
- An atom holds data. A component reads display settings, such as the Workspace currency, from their own atom.
- Every RPC query stays cached for 30 seconds after its last reader goes ([rpc.ts](src/atoms/rpc.ts)). The registry's [default idle TTL](src/atoms/app-atom-registry.ts) is shorter than a slow route code download, so without it a component fetches again what its loader just read. The TTL sits under `Atom.swr`, so revalidation on mount still runs. Equal payloads and options are the same atom. An atom whose value must outlive its readers says so where it is defined: `Atom.keepAlive` for the session, or `Atom.setIdleTTL` for a while (`recount/atom-lifetime`).
- The Workspace root preloads Projects, Clients and Activities, and keeps them subscribed while the Workspace is open. The Time entries route starts the calendar's load without awaiting it, so the page renders its empty calendar at once. The calendar also loads the weeks before and after the visible ones once those have loaded. Other data loads on demand.

## Composition

`@recount/ui` owns generic accessibility, positioning and control anatomy. Features own text, actions and outcomes. A repeated complete product pattern becomes an `App…` component in app-ui. Wrappers keep the props and children of the wrapped primitive through `BaseProps`. `StyleXProps` is the separate styling contract. Use Base UI `render` to substitute an element. When you change interactive rows, verify keyboard, focus and roles.

Compose with children before you add config props. Pass state and handlers as props before you use context. Context is for values that many unrelated descendants read, such as the app host. State lives in the component whose behavior it controls. Name props after state that the caller already has (`isSidebarOpen`), not after layout outcomes. Follow the documented composition of the library. If you do not follow it, say why.

A variant prop such as `size` sets only the look, never which parts show. It has a default only when one option is the clear middle (`md` of `sm`, `md`, `lg`). With two options, every caller names one.

A component that shows one entity takes the whole entity as one prop, such as `workspaceMember`. Do not narrow it with `Pick` or split it into fields. A component that looks up another entity by key takes its id, such as `projectId`. A generic component takes plain values, such as `name` and `imageUrl` on `AppAvatar`. Do not pass a value that the component can derive from its props or from an atom.

One place decides if a component renders. The parent decides which component fits its data, such as one menu for each row kind. The component returns `null` when it has no content to show, such as a menu with no actions. If the layout of the parent depends on the answer, the parent decides with a shared predicate.

A page composes the parts of [app-page.tsx](src/components/app-page.tsx): `AppPageHeader` for navigation and actions on the entity (archive, delete, create), an optional `AppPageToolbar` row below it for actions on the content (the submit button, a panel toggle), and `AppPageContent`. When a panel sits beside the content, put both in `AppPageBody` and the panel in `AppPanel` ([app-panel.tsx](src/components/app-panel.tsx)). The page's owner defines an open and a close action for the panel and renders the one that fits its state with `ActionIconButton`, such as `openProjectPropertiesPanelAction` and `closeProjectPropertiesPanelAction`. The layout part is `AppPanel`, the owner names its panel, such as `ProjectPropertiesPanel`, and the copy calls it the details sidebar. A page that edits one thing renders as its form, `<form.AppForm><AppPage render={<form.Form />}>`, so the submit button goes in the toolbar. A list page is [projects-page.tsx](src/features/project/projects-page.tsx) with [projects-table.tsx](src/features/project/projects-table.tsx), and a destructive action is `deleteProjectAction` in [project-actions.ts](src/features/project/project-actions.ts).

Effect atom values belong to the registry: remounting does not reset them and idle disposal is not a semantic boundary. Treat form visibility, draft identity and Workspace/day scope as separate lifetimes.

Behavior without UI is a hook. The component that owns the behavior calls it. Use a component that renders nothing only in two cases: the effect needs a provider that the same parent renders, or the effect needs its own lifetime (conditional mounting, a separate Suspense boundary). An example is `DocumentTheme` inside the registry provider of the app.

Styling follows [StyleX](#stylex): neutral hover and selection surfaces, orange for primary actions and emphasis, status colors always with text.

Create an `Intl` formatter once, not in each call: at module level and exported directly, such as `percentFormat`, or once for each currency in [makeMoneyFormat](src/lib/make-money-format.ts).

## Actions

A verb a person runs, such as Archive on a Project or Open the navigation sidebar, is an action. A feature runs an action only by rendering it.

### Define an action

Write `defineAction<Subject>` in the area that owns its subject or state, next to the area's dialogs: `<entity>-actions.ts`, such as [project-actions.ts](src/features/project/project-actions.ts), `project-properties-panel-actions.ts` or `components/app-shell/navigation-sidebar-actions.ts`. A file that holds one action is named after it, such as `sign-out-session-action.ts` (`recount/file-name-matches-export`), and takes the `<entity>-actions.ts` name when it gets a second. Start from project-actions.ts. An action is plain data, so a catalogue of hundreds stays a list of values:

- `id` is `<entity>.<verb>`, such as `project.delete`, bound to a const named `<verb><Entity>Action`, such as `deleteProjectAction` (`recount/action-id-matches-binding`, which also keeps actions out of `action/`).
- `label` holds `short`, such as "Delete", and `full`, which names the record kind, such as "Delete project", or a plain string when both copies are the same, such as `"New project"`. A label depends only on the subject, such as ``({ email }) => `Invite ${email}` ``; a verb pair, such as open and close, is two actions. `defineAction` makes every label a function, and a surface reads `action.label(subject)`.
- `icon`, and `hotkey` on an action on nothing only (the type refuses it elsewhere).
- `isAvailable(subject, selfWorkspaceMember)` decides who sees it. Derive it from the Command with `canRunCommand(selfWorkspaceMember.role, Command)`, or from a domain predicate such as `canSuspendWorkspaceMember`, never from a permission name written again. It runs during render, so it starts no work.
- `confirmation(subject)` is the question a destructive action asks first, a `ConfirmationQuestion` or `null`, such as a role change that asks only when an owner is involved. `run` never asks.
- `run(subject)` holds the whole verb: the write and its toast. Write multi-step runs with `Effect.fnUntraced(function* (project) { … })`, or return `withExitToast(...)` or `Effect.sync(...)` directly for a single step. Wrap writes with `withExitToast` from [with-exit-toast.ts](src/runtime/with-exit-toast.ts), so unhandled domain errors fail to compile and unexpected failures are reported. Data comes in as the subject. Every other step is a verb and its object, so a run reads as a list of steps: `mutateWorkspace` from [command-client.ts](src/command/command-client.ts) for a Workspace write, an Effect function from `atoms/` for a plain RPC, `navigateTo` and `isOnRoute` from [ui-services.ts](src/runtime/ui-services.ts), `trackEvent` from [analytics.ts](src/runtime/analytics.ts), and `setDeviceSetting` from [device-settings.ts](src/atoms/device-settings.ts) for a device preference. An action that starts a form opens the form's dialog through the dialog's module-level handle, such as `createProjectDialogHandle.open(null)` or `spendDialogHandle.openWithPayload(...)`, and the form owns its submit. After deleting a record, check `yield* isOnRoute(...)` before `navigateTo(...)`, so only the record's own detail page redirects.
- `runKey` names one run for the duplicate guard. `defineAction` derives it from the subject's `id` and requires it when the subject has none. It is not an identity: two bindings of one action can share it, such as a role change for each role, so a surface keys a list of actions with `toActionListItems`.

The definition owns its label, availability, question and run: a surface never spreads an action to change them. An action carries no group, section or order; the surface composes those where it renders.

An action on nothing leaves `Subject` out, so its subject is `undefined`. A list that mixes actions holds `Action<undefined>`, and `bindAction` fixes the subject of any other. A subject that may be unset, such as the target of `createSpendAction`, uses `null` in the action's own type. A parameter is part of the subject: `changeWorkspaceMemberRoleAction` takes `{ workspaceMember, role }`, and a surface binds one action for each option. `<entity>Actions` is every action on one record of an entity, in display order, typed `ReadonlyArray<Action<Entity>>`, such as `projectActions`. A surface that needs a subset defines its own module-level list.

A view control that has a shortcut or belongs in ⌘K, such as a sidebar toggle, is an action on nothing that its owner defines, such as `openNavigationSidebarAction` and `closeNavigationSidebarAction`. Other editor state (dismiss a draft) and form submits are not actions. A control that saves on change, such as a preference select, a switch or a calendar drag, runs its Effect with `useWorkspaceRunner()` / `useUserRunner()` (or `usePendingRunner(...)` when it needs `isPending`) from [use-runner.ts](src/runtime/use-runner.ts).

### Render an action

| Surface | Reads |
| --- | --- |
| [ActionButton](src/action/action-button.tsx) | `label.short`, tooltip `label.full` |
| [ActionIconButton](src/action/action-icon-button.tsx) | icon only, `aria-label` and tooltip `label.full` |
| [ActionMenu](src/action/action-menu.tsx), `ActionMenuItem` | `label.short` |
| [OnScreenRecordActions](src/action/on-screen-record-actions.tsx) | renders `ActionButton`s for a detail page header and registers them for the command menu |
| [Command menu](src/features/command-menu/command-menu.tsx) | `label.full` |

A surface that shows the record beside the control reads `short`; every other surface reads `full`. Each hides an action that is not available, and `ActionMenu` renders nothing when none is. `ActionButton` takes every `Button` prop except `children`, `onClick` and `type`; `ActionIconButton` renders an icon-only button (`size="icon-sm"`) with `aria-label={label.full}`. A menu with custom layout, such as the role radio submenu in `ActiveMemberMenu`, composes `<Menu>` with `ActionMenuItem` and [useActionRunner](src/action/action-runner.tsx). Do not run an action through an atom or a click handler of your own.

A pending run shows on the control that started it: `ActionButton`, `ActionIconButton` and the `ActionMenu` trigger set `aria-busy` and stay enabled. Menu items and command menu entries stay enabled without spinners, because the runner drops a duplicate. A control shows no success state: success is the visible change or the action's toast.

### The command menu

The menu lists sections in the order of [actionSections](src/action/action-sections.ts). Each section shows, in order: its leading entries (the "Go to" links and the Switch workspace submenu, which are links and not actions), the actions of [commandMenuCatalogue](src/features/command-menu/command-menu-catalogue.ts) in array order, then the actions on screen that registered to it. Above the sections come the record groups on screen, the most recent first, and below them the record search groups when the query is not empty. An empty group is not shown. [composeCommandMenuGroups](src/features/command-menu/compose-command-menu-groups.ts) composes these groups as a pure function a test calls without React, while [useCommandMenuGroups](src/features/command-menu/use-command-menu-groups.ts) gathers the live entries.

An action that works from anywhere goes in the catalogue under its section. An action that needs what is on screen registers while it is shown, through [on-screen-actions.ts](src/action/on-screen-actions.ts): `useOnScreenRecordActions` adds a record group (`OnScreenRecordActions` calls it for you), and `useOnScreenSectionAction(sectionId, action)` adds one action to a section, such as the sidebar toggle the shell renders. A registration has a `kind`, and unmounting removes it.

An entry either runs or opens a submenu (`kind: "run" | "submenu"`). A submenu has a title, a placeholder and its own groups, and submenus nest to any depth; Backspace on an empty query goes back one level.

Keyboard shortcuts use `@tanstack/react-hotkeys`, never a `keydown` listener. [main.tsx](src/main.tsx) mounts the root `HotkeysProvider`. Only an action on nothing has a `hotkey`, because a key press has no record to act on. The command menu registers the shortcut of every action it lists, so the menu always prints the keys that work, and a shortcut does nothing while a text field has focus. An open dialog, the confirmation dialog or the command menu suspends every global shortcut through an exclusive `HotkeysProvider` scope in [AppDialogContent](src/components/app-dialog-content.tsx) (enforced by `recount/import-ownership`), [ConfirmationDialog](src/components/confirmation-dialog.tsx) and [CommandMenu](src/features/command-menu/command-menu.tsx). A page registers its record actions once, with `OnScreenRecordActions`. Every shortcut is a value of `hotkeys` in [hotkeys.ts](src/lib/hotkeys.ts). Only page shortcuts start with `G`, and no shortcut starts another ([hotkeys.test.ts](tests/lib/hotkeys.test.ts)). The single-key shortcuts are always on, with no switch to turn them off and no remap: they never fire while a text field has focus or a dialog or the command menu is open, so they do not take what a person types. The sidebars and the menu's Navigation group read the same typed workspace and settings pages from [use-app-pages.ts](src/hooks/use-app-pages.ts), and each page names the permission its route guard asks for in [workspace-page-permissions.ts](src/lib/workspace-page-permissions.ts).

### How a run works

Every surface calls `useActionRunner().run(action, subject)`, which runs [runAction](src/action/run-action.ts) on the app runtime through `useWorkspaceRunner`. `runAction`:

1. checks `isAvailable`, and drops the run when the same `runKey` is already running, before asking;
2. asks the `confirmation` question, if any, and stops on no;
3. adds the run key to [pending-action-runs.ts](src/action/pending-action-runs.ts), a set of the keys in flight, and runs `run`;
4. removes the key when the run ends, however it ends.

It names the action in its span and logs. A second run of the same action on the same record, such as a double click or a key repeat, is dropped; another action on the record, or the same action on another record, runs, and the backend rejects conflicting writes. While a question waits for an answer, the run is not pending. Surfaces read the set themselves, so pending needs no hook and no `useTransition`.

Only `runAction` imports `askConfirmation` (`recount/import-ownership`). It writes the question into `confirmationDialogAtom` in [confirmation.ts](src/runtime/confirmation.ts), and [ConfirmationDialog](src/components/confirmation-dialog.tsx), mounted once in [main.tsx](src/main.tsx), renders that atom: an `AlertDialog` that a click outside does not close, with a destructive confirm button. After a yes it stays open until the run ends: its confirm button sets `aria-busy` and Cancel reads Close. Close or Escape during the run closes it, and the run goes on and reports by toast. A second question answers the first no.

Every run, of an action, a form submit or a `useWorkspaceRunner` / `useUserRunner` call, goes through [use-runner.ts](src/runtime/use-runner.ts) on the app runtime. Thus a run does not stop when its menu closes or its page unmounts, and two runs do not interrupt each other. Every run shows a toast for a defect.

- A Workspace write never takes the Workspace id. `mutateWorkspace`, every `workspaceRequest` and `uploadAvatarRequest` read it from the [CurrentWorkspace](src/runtime/current-workspace.ts) service. The runner provides it for each run with the id of the render that started the run, so a run keeps its Workspace when the person opens another one while it is in flight. Never make it a Layer or a value read when the write goes out. Outside a Workspace (sign in, onboarding, accepting an invitation) a run uses `useUserRunner()` or `useUserForm(...)`. Its Effect then requires `UserUiServices`, which has no `CurrentWorkspace`, so a Workspace write there does not compile; a write outside a Workspace is a `userRequest` or Better Auth. `useWorkspaceRunner()` and `useWorkspaceForm(...)` require the Workspace route and throw outside it.
- `WorkspaceUiServices` is the closed list of services that a `run`, an `onSubmit` or a `useWorkspaceRunner` run may use: `CommandClient`, `AtomRpcClient`, Better Auth, reactivity, `AtomRegistry`, `Toaster`, `Analytics`, navigation and the current Workspace. A new entry needs a second area that uses it. A capability without React (clipboard, download, `Analytics`, `Toaster`) is a Layer in `appLayer`. One that needs React (navigation, `CurrentWorkspace`) is provided in [use-runner.ts](src/runtime/use-runner.ts) and [to-user-run.ts](src/runtime/to-user-run.ts), nowhere else. A service of one area is not in the list: the area's Effect function provides its own Layer with `Effect.provide`. That Layer is built for each run, so a service with state goes in `appLayer`.

## The atom seam

The query cache is the part of this app most likely to change, so it stays behind a small seam.

- Features read data only through `useWorkspaceQuerySuspense`, `useQuerySuspense`, `useAtomValue` and `QueryResult`, and write only through actions, form submits and `useWorkspaceRunner` / `useUserRunner`, with `mutateWorkspace` and Effect functions from `atoms/`.
- `Atom`, `AsyncResult` and `AtomRegistry` from `effect/reactivity`, `appRuntime` and `appAtomRegistry` are imported only in `action/`, `atoms/`, `command/`, `runtime/`, `hooks/`, routes, `main.tsx`, `components/query-result.tsx`, and a feature's `*-state.ts` or `*-query.ts`. `recount/import-ownership` enforces it with `appUiSealedSeamAllowlist`, the files that reached past the seam when it was sealed. Take a file off the list when it stops; never add one.
- Atoms are defined at module level in those files, never in a `.tsx` file (`recount/no-atom-in-component`).
- Only `runtime/` reads [env.ts](src/env.ts).
- `effect` and `@effect/atom-react` are pinned together in the root catalog. Upgrade them in one change and run `tests/atoms/` as the contract tests.

UI state has four homes, picked by its lifetime. State of one component is `useState`. State worth a link (filters, the selected tab, an open record) is a router search param with `validateSearch`. A device preference is `Atom.kvs` in [device-settings.ts](src/atoms/device-settings.ts). State that distant components of one feature share is an atom in `<feature>-state.ts`, with its lifetime stated.

A feature reads another kind's data only through `atoms/`, never through another feature's hooks or state. Join data in a derived atom or in a selector function over plain arrays, not in a component that calls five hooks. A server join beats a client join for anything list-sized.

Errors have one vocabulary. A write's `Exit` goes to `makeExitToast`. A query failure goes to `QueryResult` or the route's error boundary. A defect is reported where it is produced.

Library idioms not used here, although the library offers them: mutation atoms (`AtomRpc.mutation`, `useAtomSet` with `mode: "promise"`), because a server write is an Effect function; `Atom.optimistic` and `registry.set` on a query atom (optimism belongs to the outbox), and `Atom.searchParam` (the router owns search params).

Start from one example of each kind:

- a query: `listProjectsQuery` in [atoms/project.ts](src/atoms/project.ts);
- a plain RPC write: `sendSupportMessageRequest` in [atoms/support.ts](src/atoms/support.ts);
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
- Region boundaries: when a page has two regions that load apart, each panel, dialog body or card gets an error boundary whose Retry refreshes the atom. `AppPanel` and `AppDialogContent` include it, so features get it by composition.
- Optimism: at the local-first cut, optimistic rows live in the outbox overlay and nowhere else. Until then a draft or preview that the editor owns covers the gap.
- Selector atoms keyed by id, such as `projectByIdQuery`: when a list passes about 500 rows, or a row reads a whole list to find one item.
- `atoms/` splits by capability into the feature that owns the data kind at about 40 files, with `appUiAreaImports` as the gate.
- Per-area catalogue lists: when a section of `commandMenuCatalogue` passes about 15 actions, each area exports its list, such as `projectCommandMenuActions`, and the catalogue composes them.
- `ActionViewer`: when `isAvailable` needs a second ambient value beside `selfWorkspaceMember`, such as the plan, both move into one `ActionViewer` argument.
- A hotkey on a record action: after a selection model names the record a key press acts on.
- A question in the middle of a run: when a run must ask after a step, `askConfirmation` becomes a service the run yields, and the `confirmation` field stays for the question asked first.
- Search of submenu entries from the root: when root search needs to reach into submenus, flatten their entries into root search results.
- `useOnScreenSectionActions`: when one component registers more than one action into a section.
- Component tests render under `RegistryContext.Provider` with `AtomRegistry.make({ initialValues })` when the first wiring bug escapes (see [testing](../../docs/guides/testing.md)).

## Folder structure

- Routes are plain TanStack file routes: the folder path is the route id. A route file holds only routing: `createFileRoute`, params, `beforeLoad`, the loader and `component: ProjectDetailPage`. The page reads its params with `getRouteApi`. A layout route may compose its shell inline: JSX around `Outlet`, plus the state that shell owns, such as the sidebar toggle. Hooks that load data or start side effects, and mounted dialogs, go in a component in the route's `-components/` folder, such as [workspace-layout.tsx](src/routes/_authenticated/_profileComplete/_workspace/$workspaceSlug/-components/workspace-layout.tsx). `-components/` holds only what its layout route renders.
- `features/` holds product areas. An area for one capability takes its singular id (see above): `time-entry`, `project`, `client`, `activity`, `spend`, `workspace`, `workspace-invitation`. Other areas use names that a user knows, such as `reports`, `settings`, `auth`, `onboarding`, `support`, `command-menu` and `developer-tools`.
- `settings/` has one folder for each section, the same as `/settings/<section>`, also for a section with one file. The settings page parts are at the root of `settings/`.
- Put code in the lowest folder that contains all its users. Code for one file stays in that file. Code for one area goes in that area. A helper that imports nothing from Recount goes in `utils/`, also with one user, such as `slugify`. Other code for two or more areas goes in `components/` (React components), `hooks/` (React hooks) or `lib/` (code without React that uses Recount types, such as formatters and codecs). `action/`, `atoms/`, `runtime/`, `command/` and `host/` keep their own hooks.
- An area owns the views of its entity, such as `spend/` for the Spends table that the project page also shows. Another area imports them from the top level of the owning area, never from its subfolders, and only along an edge listed in `appUiAreaImports` in [import-ownership](../../tools/oxlint/recount/rules/import-ownership.ts). Only routes import routes, shared folders never import features, and only `atoms/`, `command/` and `runtime/` reach the RPC client and reactivity keys. Outside `command/`, code imports only `command-client.ts` from it, except `runtime.ts`, which wires the app layer. `components/` holds patterns and library adapters that no single area owns, such as `AppTable` and `ColorDot`.
- A dialog mounts in the page that holds its triggers. It mounts in the Workspace layout only when it navigates away from the page that opens it, or when two areas open it.
- `atoms/` holds the client's data access, as queries and write functions with one file for each kind of data, plus state that more than one area reads: the session, the clock and device settings. The screens that read data change frequently, but the data does not. A feature keeps its own screen state, such as `calendar-state.ts`. At the local-first cut, `atoms/` merges with `command/`.
- Name files for what they are: `projects-page.tsx`, `project-detail-page.tsx`, `projects-table.tsx`, `create-project-dialog.tsx`, `billing-settings-page.tsx`. A file with one export is named after it, such as `get-calendar-lanes.ts` for `getCalendarLanes`, or after the type it builds, such as `calendar-gesture.ts` for `startCalendarGesture` and `CalendarGesture`. A file with several exports is named for the concept they share, such as `date-time.ts`. Files in `hooks/` are `use-….ts` and export only hooks. `atoms/` files are named by data kind instead, so the next query lands beside the first. The lint rule `recount/file-name-matches-export` checks this. Make a subfolder for a part of an area with several files, such as `time-entry/calendar/`. Do not make folders for file kinds (`components/`, `hooks/`) in a feature, and do not add `index.ts` barrels.
- Name identifiers by kind. A server query is its RPC verb and noun plus `Query`: `get` for one item, `list` for a collection, such as `listProjectsQuery`. A one-shot server RPC — whether a plain write or an uncached read carrying typed credentials — is an Effect function ending in `Request`, such as `sendSupportMessageRequest`, `previewImportRequest`, or `uploadAvatarRequest`. A query is an atom. A write runs in an action, a form submit or `useWorkspaceRunner` / `useUserRunner`, all on the app runtime, so two runs do not interrupt each other and leaving the page does not stop a write. Local state ends in `Atom`, and a boolean atom starts with `is`, such as `isNavigationSidebarOpenAtom`. A form schema is `<Verb><Entity>Form`, such as `UpdateWorkspaceForm`. An exported component carries its area's noun, such as `ImportClientsStep`, so names stay unique as areas grow. A running operation is `isPending`, or `is<Verb>Pending` when one scope has two runs, such as `isDeletePending`. Pending is derived from the running operation by whoever owns the run. Never set a boolean by hand. A form reads `form.state.isSubmitting`, an action button reads the runner's store, and a standalone run wraps `useWorkspaceRunner()` / `useUserRunner()` in `usePendingRunner(...)` when it needs `isPending`. Disable Back or Cancel when leaving the current step would let a pending result advance the flow or allow a duplicate submission.
- An action, a form submit and a `useWorkspaceRunner` / `useUserRunner` run write the same way: `yield* mutateWorkspace(…)` or an Effect function from `atoms/`. A plain RPC write is written once, as the Effect function, and every surface runs that one.

## StyleX

For StyleX work, follow the [official Style Authoring Guide](https://stylexjs.com/docs/llm-resources#style-authoring-guide).

- Name a style for its element, then its state: `indicator`, `indicatorOverspent`, `remainingOverspent`.
- Write each color token as a `light-dark(light, dark)` pair. Dark mode is the `color-scheme` on `<html>`, not a theme class. Thus the page has the correct colors before React mounts.

### Motion

- Use `$duration` and `$easing` from `@recount/ui/tokens.stylex` for each CSS transition.
- Use `motionTransitions` from `@recount/ui/motion` for `motion` animations.
- Animate state changes (hover, color, size) with StyleX transitions. Use the `motion` package only for elements that mount or unmount, or that need springs, gestures, or layout animation.
- Reduced motion is handled globally: a rule in [index.css](src/index.css) covers CSS transitions and animations, and `MotionConfig` in [main.tsx](src/main.tsx) covers `motion`. Components need no check of their own.
