import { Transaction } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer, Option } from "effect";
import { SqlError } from "effect/sql";

import { Database } from "./database.ts";

const AfterCommitCallbacks = Context.Reference<
  Option.Option<Array<Effect.Effect<void>>>
>("@recount/db/AfterCommitCallbacks", {
  defaultValue: () => Option.none(),
});

export const transactionPgLayer = Layer.effect(
  Transaction,
  Effect.gen(function* () {
    const database = yield* Database;

    return Transaction.of({
      withTransaction: (workspaceId) =>
        Effect.fnUntraced(function* <A, E, R>(effect: Effect.Effect<A, E, R>) {
          if (Option.isSome(yield* AfterCommitCallbacks)) {
            return yield* Effect.die(
              new Error(
                "Transaction.withTransaction ran inside another transaction."
              )
            );
          }

          const callbacks: Array<Effect.Effect<void>> = [];

          const result = yield* database.drizzle
            .transaction(() =>
              Effect.gen(function* () {
                yield* database.drizzle
                  .execute(
                    sql`select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '30s', true), pg_advisory_xact_lock(hashtextextended(${`workspace-write-order:${workspaceId}`}, 0))`
                  )
                  .pipe(Effect.orDie);

                return yield* Effect.provideService(
                  effect,
                  AfterCommitCallbacks,
                  Option.some(callbacks)
                );
              })
            )
            .pipe(Effect.catchIf(SqlError.isSqlError, Effect.die));

          yield* Effect.forEach(
            callbacks,
            (callback) =>
              callback.pipe(
                Effect.catchCause((cause) =>
                  Effect.logError("Transaction.afterCommit hook failed", cause)
                )
              ),
            { concurrency: 1, discard: true }
          );

          return result;
        }),
      afterCommit: Effect.fnUntraced(function* (callback) {
        const afterCommitCallbacks = yield* AfterCommitCallbacks;

        if (Option.isNone(afterCommitCallbacks)) {
          return yield* Effect.die(
            new Error("Transaction.afterCommit ran outside a transaction.")
          );
        }

        afterCommitCallbacks.value.push(callback);

        return yield* Effect.void;
      }),
    });
  })
);
