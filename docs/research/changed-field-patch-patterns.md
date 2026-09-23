# Changed-field PATCH patterns in other projects

Researched 2026-09-23 against primary documentation and source. These are examples of implementation approaches, not a survey establishing which is most common. No application code changed.

## Directus: the form maintains a sparse edits object

Directus provides a concrete production application example. Its item composable keeps the fetched `item` separately from `edits`, initially `{}`. At save time it merges defaults, the item, and edits for validation, but sends the edits (including any required clearing of conditionally hidden fields) as the HTTP PATCH body. On success it takes the response as the new item and clears edits. [Item composable source](https://github.com/directus/directus/blob/main/app/src/composables/use-item/index.ts)

The shared form renders initial values overlaid with the edits. Its generic `setValue` function inserts a field into the edits object, and `unsetValue` deletes it. Consequently, individual edit pages do not need conditional spreads for every field. [Shared form source](https://github.com/directus/directus/blob/main/app/src/components/v-form/v-form.vue)

Reverting is handled too: outside batch mode, the shared field component compares the new value with the initial value using `isEqual`; when they match, it emits the unset event instead of retaining the update. [Field component source, `emitValue`](https://github.com/directus/directus/blob/main/app/src/components/v-form/components/form-field.vue)

Conceptually: fetched item + staged edits = displayed/validated values; staged edits = request payload. This is a maintained sparse form model, not a full form sent to a PATCH endpoint and not a submit-time diff.

## React-admin: let the data provider compute the diff

React-admin's update API passes `{ id, data, previousData }`. Its official documentation explicitly says `data` can be either a complete record or selected fields, and explains that providers can use `previousData` to compute a diff for PATCH requests. The framework's components include that previous record. [Official `useUpdate` documentation](https://marmelab.com/react-admin/useUpdate.html#params)

This is an extension point, not evidence that react-admin automatically removes unchanged fields by default. The relevant pattern for Recount is putting comparison in one shared adapter/helper rather than repeating it in every form.

## React Hook Form: built-in extraction of dirty values

React Hook Form's current API supports `getValues(undefined, { dirtyFields: true })` to retrieve dirty field values. This is an existing form-library capability, not a separate PATCH protocol and not a claim that all applications using the library submit sparse requests. [Official documentation source](https://github.com/react-hook-form/documentation/blob/master/src/content/docs/useform/getvalues.mdx)

## Implications for Recount

Sparse update APIs are compatible with clean form code. The conditional spread approach is an implementation choice, not a requirement of PATCH semantics.

For Recount's existing TanStack Form setup, a small shared helper that compares validated form values against the editing baseline is likely less disruptive than recreating Directus's staged edit model alongside TanStack's full-value state. Keep the baseline tied to the editing session and advance it after a successful save; comparing against a newly refreshed server record could misclassify remote changes as local intent.

For the current primitive fields, shallow field equality is sufficient. If the helper grows, decide explicitly how nested values, arrays, normalized schema output, null, and missing fields work. Sparse updates reduce accidental overwrites of untouched fields; they do not themselves detect conflicts on the same edited field.
