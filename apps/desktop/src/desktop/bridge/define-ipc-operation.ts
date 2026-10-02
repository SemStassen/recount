import { Effect, Schema } from "effect";

/** One operation contract owns validation and the plain-data IPC reply codec. */
export const defineIpcOperation = <P extends Schema.Constraint, A, AI, E, EI>({
  payload,
  success,
  error,
}: {
  readonly payload: P;
  readonly success: Schema.Codec<A, AI>;
  readonly error: Schema.Codec<E, EI>;
}) => {
  const reply = Schema.toCodecJson(Schema.Result(success, error));

  const args = Object.is(payload, Schema.Void)
    ? Schema.Tuple([])
    : Schema.Tuple([payload]);

  return {
    payload,
    reply,
    handle:
      <R>(handler: (payload: P["Type"]) => Effect.Effect<A, E, R>) =>
      (...rawArgs: ReadonlyArray<Schema.Json | undefined>) =>
        Schema.decodeUnknownEffect(args)(rawArgs).pipe(
          Effect.orDie,
          Effect.flatMap((decoded) => handler(decoded[0])),
          Effect.result,
          Effect.flatMap(Schema.encodeEffect(reply)),
          Effect.orDie
        ),
    decode: (raw: Schema.Json) =>
      Schema.decodeUnknownEffect(reply)(raw).pipe(
        Effect.orDie,
        Effect.flatMap(Effect.fromResult)
      ),
  };
};
