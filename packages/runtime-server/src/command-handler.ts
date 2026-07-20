import { Database } from "@recount/db";
import { Effect, Schema } from "effect";

export const makeCommandHandler = Effect.gen(function* () {
  const database = yield* Database;

  return <
    Command,
    AuthorizationError,
    AuthorizationRequirements,
    Success,
    Failure,
    Requirements,
  >(
    schema: Schema.Codec<Command, unknown>,
    authorize: (
      command: Command
    ) => Effect.Effect<void, AuthorizationError, AuthorizationRequirements>,
    authorizeInTransaction: (
      command: Command
    ) => Effect.Effect<void, AuthorizationError, AuthorizationRequirements>,
    run: (command: Command) => Effect.Effect<Success, Failure, Requirements>
  ) =>
    (payload: unknown) =>
      Effect.gen(function* () {
        const command = yield* Schema.decodeUnknownEffect(schema)(payload);
        yield* authorize(command);
        return yield* database.withTransaction(
          authorizeInTransaction(command).pipe(Effect.andThen(run(command)))
        );
      });
});
