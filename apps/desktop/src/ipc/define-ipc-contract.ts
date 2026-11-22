import { Effect, Schema, SchemaAST } from "effect";

type Payload = Schema.Codec<unknown, unknown>;

const JsonArgs = Schema.Array(Schema.Json);

/** The arguments a caller passes: none for a `Schema.Void` payload, else the payload. */
export type PayloadArgs<P extends Payload> = P extends typeof Schema.Void
  ? []
  : [payload: P["Type"]];

/**
 * One request from the renderer to the main process. The contract owns both ends of the wire: it
 * encodes the payload and the reply to JSON and decodes them again, so callers pass and receive
 * domain values only.
 */
export interface IpcContract<Channel extends string, P extends Payload, A, E> {
  readonly channel: Channel;
  readonly encodeArgs: (
    ...payload: PayloadArgs<P>
  ) => Effect.Effect<ReadonlyArray<Schema.Json>>;
  readonly handle: <R>(
    handler: (payload: P["Type"]) => Effect.Effect<A, E, R>
  ) => (
    ...rawArgs: ReadonlyArray<Schema.Json | undefined>
  ) => Effect.Effect<Schema.Json, Schema.SchemaError, R>;
  readonly decode: (
    raw: Schema.Json
  ) => Effect.Effect<A, E | Schema.SchemaError>;
}

export const defineIpcContract = <
  const Channel extends string,
  P extends Payload,
  A,
  AI,
  E,
  EI,
>(
  channel: Channel,
  {
    payload,
    success,
    error,
  }: {
    readonly payload: P;
    readonly success: Schema.Codec<A, AI>;
    readonly error: Schema.Codec<E, EI>;
  }
): IpcContract<Channel, P, A, E> => {
  const reply = Schema.toCodecJson(Schema.Result(success, error));

  const args = Schema.toCodecJson(
    SchemaAST.isVoid(payload.ast) ? Schema.Tuple([]) : Schema.Tuple([payload])
  );

  return {
    channel,
    encodeArgs: (...input) =>
      Schema.encodeUnknownEffect(args)(input).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(JsonArgs)),
        Effect.orDie
      ),
    handle:
      (handler) =>
      (...rawArgs) =>
        Effect.gen(function* () {
          const [decoded] = yield* Schema.decodeUnknownEffect(args)(rawArgs);
          const result = yield* Effect.result(handler(decoded));

          return yield* Schema.encodeEffect(reply)(result);
        }),
    decode: (raw) =>
      Schema.decodeEffect(reply)(raw).pipe(Effect.flatMap(Effect.fromResult)),
  };
};

export type ChannelsOf<
  Capabilities extends Readonly<
    Record<string, Readonly<Record<string, { readonly channel: string }>>>
  >,
> = {
  [
    Capability in keyof Capabilities
  ]: Capabilities[Capability][keyof Capabilities[Capability]]["channel"];
}[keyof Capabilities];
