# Form schema inputs and default values

Investigated 2026-09-24. No application code changed for this audit.

## Recommendation

Keep the project form's explicit `const defaultValues: typeof updateProjectSchema.Encoded = { ... }` annotation and decode the submitted values with `Schema.decodeEffect(updateProjectSchema)`. This expresses the intended boundary: editable form state contains schema inputs, while the domain operation receives validated schema outputs. TanStack's official submission guide demonstrates the equivalent pattern with an annotated `z.input<typeof schema>` variable, then parses the submitted value. Its validation guide explicitly says Standard Schema validation does not provide transformed values. [Submission handling](https://tanstack.com/form/latest/docs/framework/react/guides/submission-handling#transforming-data-with-standard-schemas), [validation](https://tanstack.com/form/latest/docs/framework/react/guides/validation#standard-schema-libraries).

In installed Effect 4.0.0-rc.112, `Schema.toStandardSchemaV1` returns `StandardSchemaV1<S["Encoded"], S["Type"]> & S`: `.Encoded` is precisely the adapter's input side. The installed TanStack `FormValidateOrFn<TFormData>` accepts `StandardSchemaV1<TFormData, unknown>`, and its adapter uses validation errors rather than replacing form state with the decoder's successful output. [Versioned Effect source](https://github.com/Effect-TS/effect/blob/effect%404.0.0-rc.112/packages/effect/src/Schema.ts), [TanStack validation guide](https://tanstack.com/form/latest/docs/framework/react/guides/validation#standard-schema-libraries).

The annotation widens a branded `ClientId | null` loaded from the query to the schema input `string | null` and checks the defaults' structure. It does not change the runtime value or remove the domain schema's brand. Using `satisfies` checks assignability but can preserve a narrower inferred property type; it is not a reliable substitute when the objective is to select the form's input type. A cast can force the same resulting type but offers weaker checking than annotating the variable. [TypeScript satisfies documentation](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html#the-satisfies-operator).

`Schema.encodeSync` is appropriate when preparing defaults actually requires conversion from decoded values to encoded values, for example a Date object to a string. Here the representation is already strings, null, and booleans; selecting the input type needs no runtime encoding. Encoding the complete update schema would also require its decoded, branded output shape rather than the query's plain-string name. This is an assessment of this form, not a general prohibition on encoding defaults. [Effect Schema source](https://github.com/Effect-TS/effect/blob/effect%404.0.0-rc.112/packages/effect/src/Schema.ts).

## Reference repositories

The three Effect-oriented application references were shallow-cloned from their public default branches into temporary directories. The findings below are fixed to the checked commits, not inferred from repository descriptions.

| Reference | Observed pattern | Relevance |
| --- | --- | --- |
| Hazel, `f033d6058021f0cac6a4e461c902122eab32ed91` | Its create-channel form uses TanStack Form with ArkType, derives `ChannelFormData` from its schema, and casts `defaultValues` to that type. Its direct-message form similarly derives a string-array form type and casts defaults. | Supports deliberately controlling schema-derived default-value types. Does not demonstrate Effect `.Encoded`, and its casts are weaker than Recount's checked annotation. |
| Maple, `76c4de76da51b6559cb40e7f8fb81e2171481ae0` | No `useForm`, `useAppForm`, `@tanstack/react-form`, or `react-hook-form` matches in the inspected TypeScript/TSX/JSON sources. Its sign-in form uses React state and native form submission; the Effect Standard Schema adapter on that route validates router search parameters. | No comparable TanStack form inference example found. Router decoding is a different integration. |
| Executor, `9e143d99c28f4c26d9e2cb1b136658048fecd3cb` | The shared React form component imports `Controller`, `FormProvider`, `useFormContext`, and `useFormState` from React Hook Form. | Different form integration; not evidence for TanStack's Standard Schema input/output handling. |

Sources: [Hazel create-channel form](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/modals/create-channel-modal.tsx#L20-L51), [Hazel direct-message form](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/modals/create-dm-modal.tsx#L24-L71), [Maple sign-in route](https://github.com/MapleTechLabs/maple/blob/76c4de76da51b6559cb40e7f8fb81e2171481ae0/apps/web/src/routes/sign-in.tsx#L16-L22), [Maple native submit](https://github.com/MapleTechLabs/maple/blob/76c4de76da51b6559cb40e7f8fb81e2171481ae0/apps/web/src/routes/sign-in.tsx#L59-L82), [Executor shared form component](https://github.com/UsefulSoftwareCo/executor/blob/9e143d99c28f4c26d9e2cb1b136658048fecd3cb/packages/react/src/components/form.tsx#L1-L17).

## Scope and limits

This is a targeted audit of the most relevant application references in `opencode.jsonc`, plus the owning libraries' primary documentation and installed source contracts. It does not claim to audit all configured repositories or every historical form. No exact Effect-plus-TanStack branded-defaults example was found in the three application references. The strongest evidence for the chosen pattern is TanStack's own input-typed defaults example together with Effect's explicit adapter signature.
