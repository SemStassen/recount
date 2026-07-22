import { Database } from "@recount/db";
import { Effect, Schema } from "effect";

/**
 * Builds the shared request-command execution pipeline.
 *
 * Commands are decoded and authorized before a transaction is opened. Checks
 * that depend on mutable persisted state belong in `execute`, which runs inside
 * the transaction with the domain operation.
 */
export const makeCommandExecutor = Effect.gen(function* () {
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
    authorizeRequest,
    execute,
  }: {
    readonly schema: Schema.Codec<Command, Encoded, DecodingServices>;
    readonly payload: Encoded;
    readonly authorizeRequest: (
      command: Command
    ) => Effect.Effect<void, AuthorizationError, AuthorizationRequirements>;
    readonly execute: (
      command: Command
    ) => Effect.Effect<Success, Failure, Requirements>;
  }) =>
    Schema.decodeEffect(schema)(payload).pipe(
      Effect.tap(authorizeRequest),
      Effect.flatMap((command) => database.withTransaction(execute(command)))
    );
});
