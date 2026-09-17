# Guards when mapping Effect errors

Checked 2026-09-16 against primary source implementation code.

## T3 Code: direct Effect.mapError wrapping

At revision `ccf220be205f0e509021dbc8cbda90daa638e20d`, CursorAdapter maps crypto errors directly into ProviderAdapterRequestError. More tellingly, its generic `mapExtensionFailure<A, E, R>` accepts any error type E and unconditionally constructs an AcpTransportError containing the original cause and operation context:

```ts
Effect.mapError(
  (cause) =>
    new EffectAcpErrors.AcpTransportError({
      detail: "Failed to process Cursor ACP extension event.",
      cause,
    })
);
```

Neither mapping checks whether the error already has the target type. [Source, lines 349–371](https://github.com/pingdotgg/t3code/blob/ccf220be205f0e509021dbc8cbda90daa638e20d/apps/server/src/provider/Layers/CursorAdapter.ts#L349-L371).

## Effect's Node HTTP adapter

At revision `a7a71921dee10f96e0d617e5895c6445e02a7d56`, the Node HTTP client's stream-body branch maps the outgoing stream's errors directly to an HTTP encoding error:

```ts
Stream.mapError(
  body.stream,
  (cause) =>
    new Error.HttpClientError({
      reason: new Error.EncodeError({ request, cause }),
    })
);
```

There is no target-error guard in this mapping. This example uses `Stream.mapError`, the stream error-channel equivalent, rather than `Effect.mapError`. It provides a first-party example of direct wrapping at a transport boundary; it does not establish a rule for every mapping or claim that the repository never uses guards. [Source, lines 495–503](https://github.com/Effect-TS/effect/blob/a7a71921dee10f96e0d617e5895c6445e02a7d56/packages/platform/node/src/NodeHttpClient.ts#L495-L503).

## Interpretation

A guard is a deliberate policy to preserve errors already in the target form, not boilerplate inherently required by an error-channel mapping. Direct wrapping is appropriate when adding boundary context is intended. Avoiding nested copies of the same error type can instead be achieved by narrowing the source operation's error contract and normalizing once. These are architectural conclusions from the examples, not requirements imposed by Effect.
