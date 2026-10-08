import { Effect, Schema } from "effect";

/** One IPC operation owns its channel, validation, and plain-data reply codec. */
export const defineIpcContract = <
  const Channel extends string,
  P extends Schema.Constraint,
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
) => {
  const reply = Schema.toCodecJson(Schema.Result(success, error));

  const args = Object.is(payload, Schema.Void)
    ? Schema.Tuple([])
    : Schema.Tuple([payload]);

  return {
    channel,
    payload,
    reply,
    handle:
      <R>(handler: (payload: P["Type"]) => Effect.Effect<A, E, R>) =>
      (...rawArgs: ReadonlyArray<Schema.Json | undefined>) =>
        Schema.decodeUnknownEffect(args)(rawArgs).pipe(
          Effect.flatMap((decoded) =>
            handler(decoded[0]).pipe(
              Effect.result,
              Effect.flatMap(Schema.encodeEffect(reply))
            )
          )
        ),
    decode: (raw: Schema.Json) =>
      Schema.decodeUnknownEffect(reply)(raw).pipe(
        Effect.flatMap(Effect.fromResult)
      ),
  };
};

interface Operation {
  readonly channel: string;
  readonly payload: Schema.Constraint;
  readonly reply: Schema.Constraint;
}

export type Invoke<Contract extends Operation> = (
  ...args: [Contract["payload"]["Encoded"]] extends [Schema.Void["Encoded"]]
    ? []
    : [payload: Contract["payload"]["Encoded"]]
) => Promise<Contract["reply"]["Encoded"]>;

/** The plain-data methods exposed by preload, inferred from IPC declarations. */
export type BridgeOf<
  Capabilities extends Readonly<
    Record<string, Readonly<Record<string, Operation>>>
  >,
> = {
  readonly [Capability in keyof Capabilities]: {
    readonly [Name in keyof Capabilities[Capability]]: Invoke<
      Capabilities[Capability][Name]
    >;
  };
};

export type OperationsOf<
  Capabilities extends Readonly<
    Record<string, Readonly<Record<string, Operation>>>
  >,
> = {
  [
    Capability in keyof Capabilities
  ]: Capabilities[Capability][keyof Capabilities[Capability]];
}[keyof Capabilities];
