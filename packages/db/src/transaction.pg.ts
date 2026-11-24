import { Transaction } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Ref } from "effect";
import { SqlError } from "effect/sql";

import { Database } from "./database.ts";

// The effects to run once the open transaction commits; none outside a transaction.
const AfterCommit = Context.Reference<
  Option.Option<Ref.Ref<ReadonlyArray<Effect.Effect<void>>>>
>("@recount/db/AfterCommit", { defaultValue: () => Option.none() });

export const transactionPgLayer = Layer.effect(
  Transaction,
  Effect.gen(function* () {
    const database = yield* Database;

    return Transaction.of({
      withTransaction: (workspaceId) =>
        Effect.fnUntraced(function* <A, E, R>(effect: Effect.Effect<A, E, R>) {
          if (Option.isSome(yield* AfterCommit)) {
            return yield* Effect.die(
              new Error(
                "Transaction.withTransaction ran inside another transaction."
              )
            );
          }

          const afterCommit = yield* Ref.make<
            ReadonlyArray<Effect.Effect<void>>
          >([]);

          const result = yield* database.drizzle
            .transaction(() =>
              database.drizzle
                .execute(
                  sql`select pg_advisory_xact_lock(hashtextextended(${`workspace-write-order:${workspaceId}`}, 0))`
                )
                .pipe(
                  Effect.orDie,
                  Effect.andThen(
                    Effect.provideService(
                      effect,
                      AfterCommit,
                      Option.some(afterCommit)
                    )
                  )
                )
            )
            .pipe(Effect.catchIf(SqlError.isSqlError, Effect.die));

          yield* Effect.forEach(
            yield* Ref.get(afterCommit),
            (committed) => committed,
            {
              concurrency: 1,
              discard: true,
            }
          );

          return result;
        }),
      afterCommit: Effect.fnUntraced(function* (effect) {
        const afterCommit = yield* AfterCommit;

        if (Option.isNone(afterCommit)) {
          return yield* Effect.die(
            new Error("Transaction.afterCommit ran outside a transaction.")
          );
        }

        return yield* Ref.update(afterCommit.value, (effects) => [
          ...effects,
          effect,
        ]);
      }),
    });
  })
);
