# Shared frontend guide

Use this guide for forms, query state, route loading, and UI composition. [Interface](../../packages/app-ui/README.md) owns shared product UI; [UI](../../packages/ui/README.md) owns product-neutral primitives. Host access follows the [architecture guide](../architecture.md#host-capabilities).

## Forms and sparse updates

Define form schemas from canonical entity fields where semantics agree. Editable state uses the schema's `Encoded` type; decode submitted values before invoking transport. Code that reads a live draft as domain values, such as the Time Entry preview, decodes it through the same schema rather than re-branding fields by hand. Standard Schema validation in the installed TanStack Form v1 integration reports validation issues without replacing form state with transformed outputs. A checked `const defaultValues: typeof schema.Encoded = …` annotation selects the input type, including unbranded editable strings. Encode defaults when representation conversion is actually required.

Start with [create-project-dialog.tsx](../../packages/app-ui/src/features/project/create-project-dialog.tsx) and the shared [app-form.tsx](../../packages/app-ui/src/components/app-form.tsx). Treat examples as starting points, not evidence that every failure/recovery path is complete.

For updates, validate the complete editable values, then use [changedValues](../../packages/app-ui/src/lib/utils/changed-values.ts) to produce a sparse Patch. Omission means unchanged; explicit `null` or `false` remains intent. A changed-and-reverted field should disappear from the patch. Merge the Patch into the entity before checking full domain invariants.

The helper compares supplied own fields using Effect equality; it is not a deep-diff protocol, deletion mechanism, or conflict detector. [Its tests](../../packages/app-ui/src/lib/utils/changed-values.test.ts) define its supported behavior. Make the editing baseline deliberate when adding autosave or live refresh: advance it after success, preserve edits after failure, and account for edits made during an in-flight save. The current project page compares with its subscribed query value; do not claim it already implements an isolated editing-session baseline.

Controls own conversion between widget values and form input. Use stable primitive option identities, including epoch milliseconds for finite instant choices. Nullable selection and a clear action are different from a distinct selectable domain item; honor the chosen primitive's contract. Keep clear behavior in the shared control adapter and domain record mapping in the feature.

## Query state and route loading

Browser RPC/query wrappers live in [atoms/rpc.ts](../../packages/app-ui/src/atoms/rpc.ts) and [atoms/workspace-rpc.ts](../../packages/app-ui/src/atoms/workspace-rpc.ts). They decode response values and supply Workspace transport context. They are query/mutation state, not a client command runtime.

Effect query atoms yield `AsyncResult`, not an unwrapped entity. Render them with [QueryResult](../../packages/app-ui/src/components/query-result.tsx), or `useWorkspaceAtomSuspense` where a route already loaded the data: both keep the last value when a refresh fails and show a failure with Reload only when there is no value yet. Reload refreshes the page, so pages wire no retry. Do not fall back to an empty array; it hides failures. Queries revalidate when a view mounts or Recount regains focus and the value is older than ten seconds ([revalidation.ts](../../packages/app-ui/src/atoms/revalidation.ts)).

Every failure the user sees goes through [failureMessage](../../packages/app-ui/src/lib/failure-message.ts). Its message map is partial: an error without a message, including transport, session, and server failures, gets common copy. Every key must be an error the RPC declares, so a misspelled tag or one the RPC no longer declares fails to compile.

Components subscribe to query atoms for ongoing data. A route loader can prewarm data, verify existence, or produce route-owned metadata. Refresh the router when that route-owned state needs recomputation; refreshing subscribed query state and invalidating the router solve different needs. Mutations and Workspace queries require reactivity keys from [reactivity-keys.ts](../../packages/app-ui/src/atoms/reactivity-keys.ts), scoped per Workspace and data kind. Saved data appears when the invalidated queries refetch; mutations do not patch cached queries.

The Workspace root preloads Projects, Clients, and Activities in parallel before rendering. It keeps those query atoms subscribed while the Workspace is open and surfaces a failed first read through the error boundary. Pages read the same atoms; the loader does not create separate catalog snapshots. Time Entries and other page-specific data remain demand-loaded.

Those three catalogs have a 30-second idle TTL to bridge the preload-to-layout handoff. This is unused-cache retention, not polling: mounted subscriptions keep the queries alive, and invalidation still refreshes them normally.

Examples: [project list](../../packages/app-ui/src/routes/_authenticated/_workspace/$workspaceSlug/_app/projects/index.tsx) subscribes in its component; [project detail](../../packages/app-ui/src/routes/_authenticated/_workspace/$workspaceSlug/_app/projects/$projectId/index.tsx) checks existence in its loader and subscribes in its component. Suspense consumers need suitable loading/error boundaries. Avoid maintaining a separate immutable loader snapshot as the only source for a changing list.

## Composition and styling

Routes own routing and persistent shells; `features/` owns capability screens and supporting UI. The Time Tracking page, calendar, editor, and suggestions stay together under [features/time-tracking](../../packages/app-ui/src/features/time-tracking). Workspace sidebar and timer controls stay with the Workspace route. Use named owners rather than a generic `internal/` bucket; extract shared UI only when a real caller or repeated pattern warrants it.

Treat form visibility, draft identity, and Workspace/day scope as distinct lifetimes. Effect atom values belong to a registry: remounting a component does not guarantee reset, and idle disposal is not a semantic scope boundary. Work Suggestions use one in-memory list with explicit cleanup rather than session objects or persistence. Suggestion review seeds ordinary creation; it does not need another mutation path. The [calendar guide](../../packages/app-ui/src/features/time-tracking/calendar/README.md) records suggestion scope, cancellation, and clearing behavior.

Keep generic accessibility, positioning, and control anatomy in `@recount/ui`. Keep feature copy, actions, and outcomes with the feature. Promote a complete repeated product pattern into `App…` composition in interface when repeated use earns it. Generic dialog anatomy belongs in UI; a create-project dialog belongs in its feature.

Preserve the wrapped primitive's props and children contract through `BaseProps`; tighten it only when the wrapper's behavior requires it. `StyleXProps` is a separate styling contract. Use Base UI `render` for element substitution where supported; keep links, selection, and destructive action policy owned by the feature.

[app-table.tsx](../../packages/app-ui/src/components/app-table.tsx) owns TanStack-aware rendering; [list.tsx](../../packages/ui/src/components/list.tsx) owns generic list anatomy. Features may use default content or explicit row composition. Current project rows use Link roots; their Delete control prevents default navigation and propagation. When changing row interactions, verify keyboard navigation, focus, roles, and nested interactive behavior rather than assuming element substitution proves accessibility.

Follow [StyleX authoring](stylex.md). Own application layout, tokens, radii, and focus styling. Headless controls can still produce computed runtime styles; preserve their required styles through the library's merge mechanism. [The color picker](../../packages/app-ui/src/components/color-picker-popover.tsx) uses Zag inline inside the existing Popover, retaining HSBA editing state and emitting canonical hex values.

Use neutral hover/selection surfaces and orange for primary actions and meaningful emphasis. Status colors accompany text. Add primitives for concrete screen needs rather than maintaining speculative component parity with another design system.

## Time and verification

[Time-zone guidance](time-zones.md) owns instant, calendar-day, and wall-clock semantics. [Date-time utility tests](../../packages/app-ui/src/lib/utils/date-time.test.ts) cover day bounds and time choices; isolated utility tests live beside their implementation. Keep the test-scope rule in root instructions.

After route changes, run `vp run @recount/app-ui#generate-routes`; the generated route tree is not hand-edited. Relevant tests run with `vp run @recount/app-ui#test`. Run `vp check` after code changes and `vp run ready` for full verification.
