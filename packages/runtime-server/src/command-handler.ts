import { Database } from "@recount/db";
import { Effect, Schema } from "effect";

export const makeCommandHandler = Effect.gen(function* () {
  const database = yield* Database;

  return <
    Command,
    Encoded,
    DecodingServices,
    AuthorizationError,
    AuthorizationRequirements,
    Success,
    Failure,
    Requirements,
  >({
    schema,
    payload,
    authorize,
    run,
  }: {
    readonly schema: Schema.Codec<Command, Encoded, DecodingServices>;
    readonly payload: Encoded;
    readonly authorize: (
      command: Command
    ) => Effect.Effect<void, AuthorizationError, AuthorizationRequirements>;
    readonly run: (
      command: Command
    ) => Effect.Effect<Success, Failure, Requirements>;
  }) =>
    Effect.gen(function* () {
      const command = yield* Schema.decodeEffect(schema)(payload);
      yield* authorize(command);
      return yield* database.withTransaction(run(command));
    });
});
