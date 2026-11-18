# App UI

The browser-safe React application that web and desktop share. Time fields follow [time zones](../../docs/guides/time-zones.md).

- [main.tsx](src/main.tsx) composes the app. [routes](src/routes) own routing and route loading. Pages live in features.
- [features](src/features) own product areas and their pages, such as [Time Entries](src/features/time-entries/time-entries-page.tsx) and its [calendar](src/features/time-entries/calendar/AGENTS.md).
- [atoms](src/atoms) own all server query and mutation state.
- [components](src/components) own repeated Recount patterns and library adapters that two or more areas use. Generic primitives go in [ui](../ui/AGENTS.md).
- [host](src/host/index.ts) defines the capabilities that web and desktop implement.

After route changes, run `vp run @recount/app-ui#generate-routes`.

## Forms and sparse updates

Report operation outcomes with `useExitToast`. Do not write an `Exit.match` that only adds toasts.

Build form schemas from canonical entity fields. Form state is the schema's `Encoded` side (`const defaultValues: typeof schema.Encoded = …`), and decoding is the only way to domain values: decode on submit, and decode a live draft through the same schema when reading it as domain values, never re-brand fields by hand. The installed TanStack Form integration validates without replacing state with decoded output. Start from [create-project-dialog.tsx](src/features/projects/create-project-dialog.tsx) and [app-form.tsx](src/components/app-form.tsx).

Render a form as `<form.AppForm><form.Form>`. `form.Form` stops the native submit, keeps it from reaching a form it renders inside, and calls `form.handleSubmit`, and `form.AppForm` gives `form.Form` and `form.SubmitButton` the form, so put it around both. When a submit button sits outside the form element, put `form.AppForm` around both and point the button at the form with `form={formId}`.

For updates, validate all editable values. Then [changedValues](src/lib/utils/changed-values.ts) makes a sparse Patch:

- An omitted field is unchanged.
- An explicit `null` or `false` is intent.
- A field that changed and then changed back is not in the Patch.

It compares own fields with Effect equality. It is not a deep diff or a conflict detector. If you add autosave or live refresh, decide the editing baseline. Move it forward after success, keep edits after failure, and handle edits made during a save.

Controls convert between widget values and form input. Option values are stable primitives, such as ids. An option value can also be an Effect value when the control needs more than an identity, and then the control compares options with its `Equivalence` (`isItemEqualToValue`). For example, the time picker uses `DateTime.Zoned`, because its labels need the zone, and the form field stores epoch milliseconds. Clearing a nullable selection is not the same as selecting a distinct item.

## Query state and routes

[atoms/rpc.ts](src/atoms/rpc.ts) and [atoms/workspace-rpc.ts](src/atoms/workspace-rpc.ts) decode responses and supply Workspace transport context.

- Query atoms yield `AsyncResult`. Render them with [QueryResult](src/components/query-result.tsx), or with `useWorkspaceAtomSuspense` where a loader already loaded the data. Both keep the last value when a refresh fails, and show Reload only when there is no value. Do not fall back to an empty array. It hides failures.
- Every user-visible failure goes through [failureMessage](src/lib/failure-message.ts). Its map is partial and keyed by the errors the RPC declares, so a stale or misspelled key fails to compile.
- Queries revalidate on mount or window focus when they are older than ten seconds ([revalidation.ts](src/atoms/revalidation.ts)). Writes to Workspace data push their Commands with [usePushCommands](src/sync/use-push-commands.ts). An accepted push refreshes all mounted queries of the Workspace, because the server decides which tables a Command changes. Server-only mutations (imports, invitations, support) invalidate [reactivity keys](src/atoms/reactivity-keys.ts), scoped by Workspace and data kind. Writes do not patch cached queries.
- Components subscribe to query atoms for changing data. Loaders prewarm, check existence, or compute route-owned metadata. Refresh the router only when that metadata must be computed again. Example: [project detail](src/routes/_authenticated/_workspace/$workspaceSlug/_app/projects/$projectId/index.tsx).
- An atom holds data. A component reads display settings, such as the Workspace currency, from their own atom.
- Every RPC query stays cached for 30 seconds after its last reader goes ([rpc.ts](src/atoms/rpc.ts)). The registry's [default idle TTL](src/atoms/registry.ts) is shorter than a slow route code download, so without it a component fetches again what its loader just read. The TTL sits on the RPC source, under `Atom.swr`, so revalidation on mount still runs.
- The Workspace root preloads Projects, Clients and Activities, and keeps them subscribed while the Workspace is open. The Time entries route starts the calendar's load without awaiting it, so the page renders its empty calendar at once. The calendar also loads the weeks before and after the visible ones once those have loaded. Other data loads on demand.

## Composition

`@recount/ui` owns generic accessibility, positioning and control anatomy. Features own text, actions and outcomes. A repeated complete product pattern becomes an `App…` component in app-ui. Wrappers keep the props and children of the wrapped primitive through `BaseProps`. `StyleXProps` is the separate styling contract. Use Base UI `render` to substitute an element. When you change interactive rows, verify keyboard, focus and roles.

Compose with children before you add config props. Pass state and handlers as props before you use context. Context is for values that many unrelated descendants read, such as the app host. State lives in the component whose behavior it controls. Name props after state that the caller already has (`isSidebarOpen`), not after layout outcomes. Follow the documented composition of the library. If you do not follow it, say why.

A variant prop such as `size` sets only the look, never which parts show. It has a default only when one option is the clear middle (`md` of `sm`, `md`, `lg`). With two options, every caller names one.

A component that shows one entity takes the whole entity as one prop, such as `workspaceMember`. Do not narrow it with `Pick` or split it into fields. A generic component takes plain values, such as `name` and `imageUrl` on `AppAvatar`. Do not pass a value that the component can derive from its props or from an atom.

One place decides if a component renders. The parent decides which component fits its data, such as one menu for each row kind. The component returns `null` when it has no content to show, such as a menu with no actions. If the layout of the parent depends on the answer, the parent decides with a shared predicate.

A page composes the parts of [app-page.tsx](src/components/app-page.tsx): `AppPageHeader` for navigation and actions on the entity (archive, delete, create), an optional `AppPageToolbar` row below it for actions on the content (the submit button, a panel toggle), and `AppPageContent`. When a panel sits beside the content, put both in `AppPageBody` and the panel in `AppPanel` ([app-panel.tsx](src/components/app-panel.tsx)), and open it with `AppPanelToggle`. A page that edits one thing renders as its form, `<form.AppForm><AppPage render={<form.Form />}>`, so the submit button goes in the toolbar.

Effect atom values belong to the registry: remounting does not reset them and idle disposal is not a semantic boundary. Treat form visibility, draft identity and Workspace/day scope as separate lifetimes.

Behavior without UI is a hook. The component that owns the behavior calls it. Use a component that renders nothing only in two cases: the effect needs a provider that the same parent renders, or the effect needs its own lifetime (conditional mounting, a separate Suspense boundary). An example is `DocumentTheme` inside the registry provider of the app.

Styling follows [StyleX](#stylex): neutral hover and selection surfaces, orange for primary actions and emphasis, status colors always with text.

Create an `Intl` formatter once, not in each call: at module level and exported directly, such as `percentFormat`, or once for each currency in [makeMoneyFormat](src/lib/money-format.ts).

## Actions

A verb a person runs on a record, such as Archive on a Project, is an action: `defineAction<Subject>` in `features/<area>/<entity>-actions.ts`, next to the area's dialogs. Start from [project-actions.ts](src/features/projects/project-actions.ts). Its `id` is `<entity>.<verb>`, such as `project.delete`, and never changes once shipped.

- `isAvailable` decides who sees it. Derive it from the Command with `mayRunCommand(self.role, Command)`, or from a domain predicate such as `canSuspendWorkspaceMember`, never from a permission name written again. A server mutation with no Command in kernel uses `hasPermission` with the permission its server check names.
- `run` holds the whole verb, and surfaces call it through `runAction` with where it ran from, so a later hook such as telemetry sees every run. It does the write and its toast. A destructive action asks inside `run` with `context.confirm(question, write)`: the [shared confirm dialog](src/components/confirm-dialog.tsx) runs `write` and stays open when it fails. A question with its own body, such as typing a name or picking who takes over, is a feature dialog built on `ConfirmDialogContent` (export it with its first such dialog), opened by `run`.
- Surfaces render the definition: [ActionMenu](src/components/action-menu.tsx) for a row, [ActionButtons](src/components/action-button.tsx) for a page header, `ActionButton` for one verb. Each hides an action that is not available, and a menu with nothing in it is not rendered.
- An area adds its create actions and its record search to the command menu with one `<area>-command-menu.ts(x)` file, listed in [contributions.ts](src/features/command-menu/contributions.ts). The command menu imports the areas, never the other way.
- A detail page calls [useActionScope](src/hooks/use-action-scope.ts) with its entity, so the [command menu](src/features/command-menu/command-menu.tsx) lists the entity's actions and their shortcuts work. Pass a module-level action list and an entity, never a value made during render.
- Form submits, field controls and editor state (close a panel, dismiss a draft) stay where they are. They are not verbs on a record.

Keyboard shortcuts use `@tanstack/react-hotkeys`, never a `keydown` listener. The command menu registers the shortcut of every action it lists, so the menu always prints the keys that work, and a shortcut does nothing while a text field has focus. When two listed actions share a key, the innermost scope wins, so `Mod+Backspace` deletes what the page shows. [action-conventions.test.ts](src/lib/action-conventions.test.ts) checks that every action id is unique and starts with its entity. In development, the command menu warns when the shortcuts on screen clash: one key twice in a group, or a key that starts a longer shortcut such as `G`. The `recount/action-boundaries` lint rule keeps `defineAction` in action files and `confirmAction` behind `context.confirm`. The sidebar and the menu read the same pages from [useWorkspacePages](src/hooks/use-workspace-pages.ts).

## Folder structure

- A route file holds only routing: `createFileRoute`, params, `beforeLoad`, the loader and `component: ProjectDetailPage`. The page reads its params with `getRouteApi`. A route `-components/` folder holds only the shell that its layout route renders, such as the app sidebar.
- `features/` holds product areas, named as the user sees them in the sidebar and the URL: `time-entries`, `reports`, `projects`, `clients`, `activities`, `spend`, `settings`. Areas outside the sidebar use names that a user knows, such as `auth`, `onboarding` and `invitation`. Do not match a feature to a domain module only because the names are the same.
- A feature can use a named module from another feature when the dependency goes one way. For example, [Project detail](src/features/projects/project-detail-page.tsx) shows the [Project spend section](src/features/spend/project-spend-section.tsx), which spend owns. Shared components and query atoms have no feature dependencies.
- `settings/` has one folder for each section, the same as `/settings/<section>`, also for a section with one file. The settings page parts are at the root of `settings/`.
- Put code in the lowest folder that contains all its users. Code for one file stays in that file. Code for one area goes in that area. Code for two or more areas goes in `components/` (React components), `hooks/` (React hooks) or `lib/` (everything without React, such as codecs, parsers and helpers). `lib/utils/` holds only generic code that knows nothing about Recount, such as `slugify`.
- `atoms/` is the exception: all server queries and mutations stay there, one file for each kind of data. The screens that read data change frequently, but the data does not. Features keep only atoms for screen state, such as `calendar-state.ts`.
- Name files for what they are: `projects-page.tsx`, `project-detail-page.tsx`, `projects-table.tsx`, `create-project-dialog.tsx`, `billing-settings-page.tsx`. Make a subfolder for a part of an area with several files, such as `time-entries/calendar/`. Do not make folders for file kinds (`components/`, `hooks/`) in a feature, and do not add `index.ts` barrels.

## StyleX

For StyleX work, follow the [official Style Authoring Guide](https://stylexjs.com/docs/llm-resources#style-authoring-guide).

- Define styles with `stylex.create` and apply them with `stylex.props`.
- Prefer longhand properties and single-value shorthands.
- Put conditions, media queries, and pseudo-classes inside their property values.
- Use `null` to unset a property.
- Name a style for its element, then its state: `indicator`, `indicatorOverspent`, `remainingOverspent`. Delete a style when its element goes.
- Use `defineConsts` for shared static values and `defineVars` for themeable values.
- Write each color token as a `light-dark(light, dark)` pair. Dark mode is the `color-scheme` on `<html>`, not a theme class. Thus the page has the correct colors before React mounts.
- Do not combine `className` or inline `style` with a `stylex.props` spread on the same element.

### Motion

- Use `$duration` and `$easing` from `@recount/ui/tokens.stylex` for each CSS transition.
- Use `motionTransitions` from `@recount/ui/motion` for `motion` animations.
- Animate state changes (hover, color, size) with StyleX transitions. Use the `motion` package only for elements that mount or unmount, or that need springs, gestures, or layout animation.
- Reduced motion is handled globally: a rule in [index.css](src/index.css) covers CSS transitions and animations, and `MotionConfig` in [main.tsx](src/main.tsx) covers `motion`. Components need no check of their own.
