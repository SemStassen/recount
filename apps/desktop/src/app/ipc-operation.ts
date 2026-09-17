import { Effect, Schema } from "effect";

/** One operation contract owns validation and the plain-data IPC reply codec. */
export const ipcOperation = <
  P extends ReadonlyArray<unknown>,
  I extends ReadonlyArray<unknown>,
  A,
  AI,
  E,
  EI,
>(
  payload: Schema.Codec<P, I>,
  success: Schema.Codec<A, AI>,
  error: Schema.Codec<E, EI>
) => {
  const reply = Schema.toCodecJson(Schema.Result(success, error));

  return {
    payload,
    reply,
    handle:
      <R>(handler: (...args: P) => Effect.Effect<A, E, R>) =>
      (...args: ReadonlyArray<Schema.Json | undefined>) =>
        Schema.decodeUnknownEffect(payload)(args).pipe(
          Effect.orDie,
          Effect.flatMap((decoded) => handler(...decoded)),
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
