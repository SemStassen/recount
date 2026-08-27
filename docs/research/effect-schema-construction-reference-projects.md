# Effect Schema Construction References

## Scope

This note checks the repositories configured in `opencode.jsonc` for guidance on the Time Entry construction seam:

- [Effect v4 Schema basic usage](https://www.effect.website/docs/v4/schema/basic-usage)
- [HazelChat/hazel@f033d60](https://github.com/HazelChat/hazel/tree/f033d6058021f0cac6a4e461c902122eab32ed91)
- [UsefulSoftwareCo/executor@a2d1417](https://github.com/UsefulSoftwareCo/executor/tree/a2d141758e478274813c8c24d354e1fd0f66af49)

## Findings

### Effect defines three distinct construction paths

`Schema.TaggedStruct(...).make(input)` supplies its tag automatically. The [basic usage guide](https://www.effect.website/docs/v4/schema/basic-usage#simplifying-tagged-structs-with-taggedstruct) shows that callers pass the fields without `_tag`.

Effect's v4 schema type definitions distinguish the paths:

- `make` is synchronous. It applies defaults and checks, then throws if checking fails.
- `makeEffect` applies defaults and checks in an Effect, failing with `SchemaIssue.Issue`.
- `decodeUnknownEffect` decodes unknown input and is the appropriate untrusted-data path.

See [`Schema.d.ts`](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/Schema.ts) and the [basic usage guide](https://www.effect.website/docs/v4/schema/basic-usage).

### Hazel uses schemas as boundary contracts, not smart constructors

Hazel currently has no `.makeEffect(...)` call sites. Its domain models use a custom `VariantSchema` model layer to derive select, insert, update, and JSON schema variants, rather than exporting smart constructors for ordinary entities. See [`models/utils.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/models/utils.ts) and [`organization-model.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/packages/domain/src/models/organization-model.ts).

At an actual unknown-data seam, Hazel uses `Schema.decodeUnknownEffect` and maps the schema failure into an adapter error. Its bot gateway parses a durable-stream JSON payload, decodes `BotGatewayEnvelope[]`, and maps a failure to `DurableStreamGatewayError`. See [`apps/bot-gateway/src/index.ts`](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/bot-gateway/src/index.ts#L282-L310).

Hazel is evidence for keeping schema errors at an unknown-data seam. It is not a close reference for `makeTimeEntry`.

### Executor keeps shape rules in schemas and contextual rules in tagged errors

Executor's HTTP connection-create payload uses `Schema.Struct(...).check(Schema.makeFilter(...))` to require exactly one credential origin. This gives the HTTP input schema a useful validation failure. See [`connections/api.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a2d141758e478274813c8c24d354e1fd0f66af49/packages/core/api/src/connections/api.ts#L99-L146).

Its execution module separately emits `InvalidConnectionInputError` for contextual domain rules, such as a credentialed template with no inputs or mixed credential providers. See [`executor.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a2d141758e478274813c8c24d354e1fd0f66af49/packages/core/sdk/src/executor.ts#L2764-L2834) and [`errors.ts`](https://github.com/UsefulSoftwareCo/executor/blob/a2d141758e478274813c8c24d354e1fd0f66af49/packages/core/sdk/src/errors.ts#L163-L168).

The rules are not identical, but the separation is useful: schemas explain malformed input; tagged errors explain a valid input that cannot become valid domain state.

## Recommendation for Time Entry

Keep one private interval predicate.

- `TimeEntry.check(Schema.makeFilter(...))` adapts it to a field-level schema diagnostic for persisted data and future forms.
- `makeTimeEntry` adapts it to `InvalidTimeEntryIntervalError` for domain workflows.
- After the explicit rule passes, `TimeEntry.make(input, { disableChecks: true })` constructs the tagged value without running the same check twice.

The schema constructor input type should come from the public constructor method:

```ts
Parameters < typeof TimeEntry.make > [0];
```

This follows `TaggedStruct.make` exactly and avoids manually spelling `_tag` optionality with `Omit`.
