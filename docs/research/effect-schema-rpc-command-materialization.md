# Effect Schema RPC Command Materialization

## Question

In the installed Effect version, how do Schema decoding, `.make`, and `.makeEffect` differ? When an Effect RPC handler receives a payload, where is it decoded? How do optional keys and constructor defaults interact, and what is the cleanest Recount pattern for materializing a domain Command while retaining its constructor defaults?

Researched September 15, 2026 against the locally installed `effect@4.0.0-rc.112`; no external sources were used. This note is source review plus the small runtime observations recorded below, not a production-code change.

## Findings

### Construction Is Not Decoding

`Schema.decodeUnknownEffect` accepts `unknown`, runs the schema decoder, and returns the schema `Type` or a `SchemaIssue.Issue`; it retains any decoding service requirements. [Effect SchemaParser](../../node_modules/effect/src/SchemaParser.ts#L215-L247) The public `Schema.decodeUnknownEffect` wraps that issue in `SchemaError`, whereas `SchemaParser.decodeUnknownEffect` exposes the `SchemaIssue.Issue` directly. [Effect Schema](../../node_modules/effect/src/Schema.ts#L1495-L1535)

`schema.makeEffect` instead consumes the schema's constructor input (`~type.make.in`), applies constructor defaults, validates on the type side, and fails with `SchemaIssue.Issue`. [Effect SchemaParser](../../node_modules/effect/src/SchemaParser.ts#L26-L53) `schema.make` is the synchronous adapter over `makeEffect`; it throws when construction fails. [Effect SchemaParser](../../node_modules/effect/src/SchemaParser.ts#L85-L123) The public Schema API describes `.make` as appropriate for trusted input or failures that should throw, and `.makeEffect` as the composable alternative when failure must remain in the Effect error channel. [Effect Schema](../../node_modules/effect/src/Schema.ts#L193-L260)

Therefore, decoding a command schema is not a substitute for materializing it: constructor defaults are explicitly applied only by `make*`, not by decoding or encoding. [Effect Schema](../../node_modules/effect/src/Schema.ts#L5797-L5829) This agrees with Recount ADR-0004: decode unknown values at edges, use `.make` for trusted canonical values, and use `.makeEffect` for Commands. [ADR-0004](../adr/0004-command-applicability-and-schema-construction-vocabulary.md#L5-L11)

### Effect RPC Decodes Before Invoking The Handler

`Rpc.make` preserves a supplied payload Schema as `payloadSchema` (or creates a `Schema.Struct` from fields). [Effect RPC](../../node_modules/effect/src/unstable/rpc/Rpc.ts#L902-L952) The RPC server creates its payload decoder as `Schema.decodeUnknownEffect(codecFor(rpc.payloadSchema))`. [Effect RPC server](../../node_modules/effect/src/unstable/rpc/RpcServer.ts#L602-L621) On each request it decodes `request.payload`; only successful decoded values are written to the request that proceeds to the handler. [Effect RPC server](../../node_modules/effect/src/unstable/rpc/RpcServer.ts#L693-L733)

The generated client also calls `rpc.payloadSchema.make(payload)` before encoding and sending. [Effect RPC client](../../node_modules/effect/src/unstable/rpc/RpcClient.ts#L307-L345) That client-side construction is not server-side trust: the server independently decodes the serialized payload.

Consequently, the `payload` parameter in a `RpcGroup.toLayer` handler is already decoded according to the protocol schema. It is not raw transport data and should not be passed through `Schema.decodeUnknownEffect` again. It is still protocol data, not a materialized domain Command, so command construction remains necessary.

### Optional Keys And Defaults Have Separate Responsibilities

`Schema.optionalKey(S)` makes a Struct property exactly optional: the key may be omitted, rather than the value becoming `S | undefined`. [Effect Schema](../../node_modules/effect/src/Schema.ts#L2390-L2446) In particular, Effect documents `optionalKey` as allowing an absent key but not an explicit `undefined` value. [Effect Schema](../../node_modules/effect/src/Schema.ts#L2422-L2439)

`Schema.withConstructorDefault(effect)` records an effectful default for construction. It does not make a field optional on the decoding side. [Effect Schema](../../node_modules/effect/src/Schema.ts#L5775-L5829) Internally, `makeEffect` selects the constructor compiler, which applies a field's recorded constructor default; ordinary decoding uses the normal compiler instead. [Effect SchemaParser](../../node_modules/effect/src/SchemaParser.ts#L43-L52) [Effect SchemaParser](../../node_modules/effect/src/SchemaParser.ts#L1027-L1035)

Observed with the installed package:

```ts
const Command = Schema.Struct({
  id: Schema.String.pipe(
    Schema.withConstructorDefault(Effect.succeed("generated"))
  ),
  enabled: Schema.Boolean.pipe(
    Schema.withConstructorDefault(Effect.succeed(false))
  ),
});
const Payload = Schema.Struct({
  id: Schema.optionalKey(Schema.String),
  enabled: Schema.optionalKey(Schema.Boolean),
});

await Effect.runPromise(Command.makeEffect({}));
// { id: "generated", enabled: false }
await Effect.runPromise(Schema.decodeUnknownEffect(Payload)({}));
// {}
await Effect.runPromise(Schema.decodeUnknownEffect(Command)({}));
// fails: the command's encoded fields remain required for decoding
```

An explicitly supplied `undefined` also differs from omission: `Command.makeEffect({ id: undefined })` applied the constructor default in this experiment, while `Schema.decodeUnknownEffect(Payload)({ id: undefined })` failed because `optionalKey` permits absent keys, not `undefined`. JSON transport normally represents omission, not `undefined`; callers should omit defaultable fields.

Effect also supplies decoding-default combinators. `withDecodingDefaultKey` accepts an absent encoded key and supplies a default during decoding; `withDecodingDefault` also handles `undefined`. [Effect Schema](../../node_modules/effect/src/Schema.ts#L5851-L5910) [Effect Schema](../../node_modules/effect/src/Schema.ts#L5958-L6017) They are not appropriate for generated Command IDs or times here: they move default generation into protocol decoding rather than keeping the Command as the sole materialization point.

## Recount Evidence

The architecture guide says that protocol handlers materialize payloads with `Command.makeEffect` and command modules receive only materialized Commands. [Architecture guide](../module-and-runtime-architecture.md#L19-L29) ADR-0001 adds two required properties: defaults generate or normalize intent once, and a decoded already-materialized Command must require all fields rather than resample defaults. [ADR-0001](../adr/0001-materialize-commands-at-the-transport-boundary.md#L5-L11)

Recount already expresses the intended split for generated fields:

- `CreateProjectCommand` has an ID constructor default and an `isBillable` constructor default. [Project command](../../packages/modules/src/project/commands.ts#L6-L17)
- The `v1/project/create` protocol payload makes those two fields optional but keeps `name` required. [Project RPC](../../packages/protocol/src/rpc/v1/project.ts#L15-L27)
- The backend handler calls `CreateProjectCommand.makeEffect(payload)` and maps `SchemaIssue` to `BadRequest`. [Project handler](../../apps/backend/src/rpc/project.ts#L15-L35)

`StartTimerCommand` defaults its generated ID, `projectId`, and `startedAt`, but the v1 payload makes only `id` and `projectId` optional; it requires `startedAt`. [Time-tracking commands](../../packages/modules/src/time-tracking/commands.ts#L10-L33) [Time-tracking RPC](../../packages/protocol/src/rpc/v1/time-tracking.ts#L31-L44) Thus, the RPC path can retain the ID and project defaults but cannot use the command's `startedAt` default. This is not an Effect limitation: a default is available through RPC only when the protocol contract permits omission. The handler still materializes the Command with `makeEffect` and retains typed schema failure handling. [Time-tracking handler](../../apps/backend/src/rpc/time-tracking.ts#L24-L51)

## Recommended Pattern

Keep a browser-safe protocol payload schema separate from the domain Command schema. The payload should make exactly the caller-omittable fields `optionalKey`; the Command should own every default through `withConstructorDefault`. At the handler, materialize once with `.makeEffect`.

When the protocol payload has the same constructor input types as the Command, pass it directly to `.makeEffect`. When it intentionally has a weaker transport type, first decode the smallest domain aggregate at the mismatch. Do not decode the whole Command: generated defaults will not apply during decoding.

```ts
// packages/modules/src/project/commands.ts
export const CreateProjectCommand = Schema.Struct({
  id: ProjectId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => ProjectId.make(generateUUID()))
    )
  ),
  name: Project.fields.name,
  isBillable: Project.fields.isBillable.pipe(
    Schema.withConstructorDefault(Effect.succeed(false))
  ),
});

// packages/protocol/src/rpc/v1/project.ts
payload: Schema.Struct({
  id: Schema.optionalKey(ProjectId),
  name: Schema.String,
  isBillable: Schema.optionalKey(Schema.Boolean),
});

// apps/backend/src/rpc/project.ts
(payload) =>
  Effect.gen(function* () {
    const command = yield* CreateProjectCommand.makeEffect({
      ...payload,
      name: yield* SchemaParser.decodeUnknownEffect(ProjectName)(payload.name),
    });
    return yield* commandHandlers.create(command);
  });
```

For the update path, `ProjectPatch` is already the domain aggregate that owns the optional `name` field, so decoding it avoids a manual `name === undefined` branch:

```ts
const command =
  yield *
  UpdateProjectCommand.makeEffect({
    ...payload,
    patch:
      yield * SchemaParser.decodeUnknownEffect(ProjectPatch)(payload.patch),
  });
```

This keeps validation at both correct boundaries: RPC validates untrusted serialized input against the transport contract, then the backend establishes the stronger domain values needed as Command constructor input. The Command then validates and completes its canonical shape. Defaults are sampled only at the latter point.

For a non-RPC raw boundary, use the same two phases explicitly. Use `SchemaParser.decodeUnknownEffect` only when preserving `SchemaIssue.Issue` is required for the existing error mapper; public `Schema.decodeUnknownEffect` instead changes that failure to `SchemaError`. `SchemaParser` is a public namespace export of this installed package. [Effect package index](../../node_modules/effect/src/index.ts#L542)

```ts
const decodeCreateProjectPayload =
  SchemaParser.decodeUnknownEffect(CreateProjectPayload);

const materializeCreateProject = (input: unknown) =>
  Effect.gen(function* () {
    const payload = yield* decodeCreateProjectPayload(input);
    return yield* CreateProjectCommand.makeEffect(payload);
  });
```

Do not use the Command schema itself as `Rpc.make({ payload })` when it has constructor defaults: RPC server decoding will require its encoded fields, so omitted values cannot reach `makeEffect`. Do not use `withDecodingDefaultKey` for command-generated IDs/timestamps merely to reuse a schema; it changes the default's owner and conflicts with Recount's materialization rule. `Schema.toType` and `Schema.toEncoded` only select a representation side; they do not convert a constructor default into a transport-optional field. [Effect Schema](../../node_modules/effect/src/Schema.ts#L2603-L2684)

## Conclusion

Recount's two-schema, one-materialization pattern is the clean Effect `4.0.0-rc.112` solution. Effect RPC already decodes the transport payload. Keep protocol omission as `optionalKey`, keep generated/defaulted intent in `withConstructorDefault`, decode domain aggregates where a protocol type is intentionally weaker, and call `Command.makeEffect` exactly once in the handler. No production code was modified.
