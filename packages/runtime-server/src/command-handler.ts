import { Database } from "@recount/db";
import { Effect, Schema } from "effect";

export const makeCommandHandler = Effect.gen(function* () {
  const database = yield* Database;

  return <
    Command,
    Scope,
    AuthorizationError,
    AuthorizationRequirements,
    Success,
    Failure,
    Requirements,
  >(
    schema: Schema.Codec<Command, unknown>,
    authorize: (
      command: Command
    ) => Effect.Effect<Scope, AuthorizationError, AuthorizationRequirements>,
    run: (params: {
      readonly command: Command;
      readonly scope: Scope;
    }) => Effect.Effect<Success, Failure, Requirements>
  ) =>
    (payload: unknown) =>
      Effect.gen(function* () {
        const command = yield* Schema.decodeUnknownEffect(schema)(payload);
        const scope = yield* authorize(command);
        return yield* database.withTransaction(run({ command, scope }));
      });
});
