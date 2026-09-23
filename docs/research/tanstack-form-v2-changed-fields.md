# TanStack Form: changed-field submission and v2 alpha

Investigated 2026-09-23. Application dependencies and code were not changed.

## Recommendation

Keep v1 for the project-detail change. Build a sparse patch by comparing the validated `name` and `isBillable` with the last successfully saved values. TanStack already provides equality-based field/form state in v1; v2 does not remove the need to construct the transport patch. An isolated v2 experiment could be worthwhile for its schema output and composition improvements, but this particular requirement does not justify migrating every form.

## Verified release and APIs

The public npm `alpha` tag resolved to **`@tanstack/react-form@2.0.0-alpha.2`**, with `@tanstack/form-core@2.0.0-alpha.2` and `@tanstack/react-store@^0.11.0`. The React peer range supports React 18 and 19. This was checked directly against the [npm registry metadata](https://registry.npmjs.org/@tanstack%2Freact-form/alpha), rather than assuming that the rolling documentation exactly represents the published release.

I downloaded and inspected the published [core package](https://registry.npmjs.org/@tanstack/form-core/-/form-core-2.0.0-alpha.2.tgz) and [React package](https://registry.npmjs.org/@tanstack/react-form/-/react-form-2.0.0-alpha.2.tgz) in a temporary directory. The core declarations confirm:

- `isDirty` records editing history; reverting an edit does not clear it.
- `isDefaultValue` compares current values with their baseline. It exists on form state and field metadata.
- `formApi.defaultValues` exposes the baseline. `reset(values)` updates it unless explicitly disabled.
- `onSubmit` receives full `value` and `schemaOutputs`, not an automatically constructed patch.

No changed-values/dirty-fields extraction or diff method appeared in the inspected public declarations. That is an observation about alpha.2, not a promise about future releases. The [FormApi reference](https://tanstack.com/form/alpha/docs/reference/interfaces/FormApi) likewise documents the baseline and reset APIs, but no patch builder.

The [v1 basic-concepts guide](https://tanstack.com/form/latest/docs/framework/react/guides/basic-concepts) already distinguishes persistent `isDirty` from equality-based `isDefaultValue`. Locally, executing the installed 1.33.5 core confirmed: initial values are clean/default; an edit is dirty/non-default; a revert stays dirty but becomes default again; `reset(savedValues)` restores clean/default state.

## Applying this to Recount

The [project-detail route](../../packages/interface/src/routes/_app/_ready/$workspaceSlug/projects/$projectId/index.tsx) currently validates two fields and always includes both in the update. Its RPC already accepts omitted patch fields. For this flat form, explicit comparison is sufficient:

```ts
const patch = {
  ...(input.name !== saved.name ? { name: input.name } : {}),
  ...(input.isBillable !== saved.isBillable
    ? { isBillable: input.isBillable }
    : {}),
};
```

Skip the mutation when both fields match. Do not filter by truthiness: changing billability to `false` must still be submitted. Validate the complete form first, then select changed canonical values. A field changed and reverted should be omitted.

Advance the saved baseline only after success; retain edits and the old baseline after failure. Keep the `defaultValues` supplied on subsequent renders synchronized with that baseline, alongside `form.reset(savedValues)`. The current route reads a loader snapshot, so resetting only the form while continuing to feed the original project values can leave the next render with stale defaults. If editing remains enabled during an in-flight save, preserve edits made after submission rather than resetting over them.

Use a subscription to `!state.isDefaultValue` for unsaved-change UI. It can control Save availability, but does not itself produce the patch. If a schema normalizes input, diff the canonical output against canonical saved values; UI equality may otherwise report an edit that produces no persisted change.

## Adoption impact

The local surface is manageable but shared: nine `useAppForm` calls across seven route/dialog files, the shared [app-form wrapper](../../packages/interface/src/forms/app-form.tsx), and root devtools integration. Authentication, onboarding, project creation/editing, and integrations all use this wrapper.

The [official migration guide](https://tanstack.com/form/alpha/docs/migrate-from-v1) requires validator arrays and explicit trigger policies in place of event-keyed validators and `revalidateLogic`. It also changes field reads to `field.value`, `field.meta`, and `field.errors`; removes `withForm`; and replaces store subscriptions with atoms. Preserving the current validate-after-submit behavior needs conditional change triggers, not a blind rename.

The published React declarations additionally show that `createFormHookContexts` and `useFieldContext` are absent. Recount's wrapper would need to use the new helpers, such as `getFormHookHelpers().fieldComponent.strict(...)`, to inject a typed field prop. App controls are exposed on `form.Field`; the current `form.AppField` usage must migrate too. The currently exported but unused `withForm` can simply be removed.

The strongest relevant benefit is `schemaOutputs`: successful Standard Schema parsing is available directly in `onSubmit`. This could avoid Recount's current second `Schema.decodeEffect` after validation. Typed field-component compatibility and structured submit errors are other plausible benefits. These are reasons to evaluate v2 separately, rather than prerequisites for changed-field updates.

The [alpha announcement](https://tanstack.com/blog/announcing-tanstack-form-v2-alpha) describes a core rewrite released to discover and fix issues. A future experiment should pin an exact alpha, migrate the shared wrapper and all form call sites together, check compatible devtools, and verify validation timing, schema output types, server errors, reset/revert behavior, then run `vp check` and `vp run ready`. This investigation did not attempt or prove a compiling migration.
