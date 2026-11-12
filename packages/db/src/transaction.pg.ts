import { Transaction } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlError } from "effect/sql";

import { Database } from "./database.ts";

const InWorkspaceTransaction = Context.Reference<boolean>(
  "@recount/db/InWorkspaceTransaction",
  { defaultValue: () => false }
);

export const transactionPgLayer = Layer.effect(
  Transaction,
  Effect.gen(function* () {
    const database = yield* Database;

    return Transaction.of({
      withTransaction: (workspaceId) =>
        Effect.fnUntraced(function* <A, E, R>(effect: Effect.Effect<A, E, R>) {
          if (yield* InWorkspaceTransaction) {
            return yield* Effect.die(
              new Error(
                "A transaction is already open. Only the code that an RPC handler or workflow step calls opens one. The code it calls runs in that transaction and opens none."
              )
            );
          }

          return yield* database.drizzle
            .transaction(() =>
              database.drizzle
                .execute(
                  sql`select pg_advisory_xact_lock(hashtextextended(${`workspace-write-order:${workspaceId}`}, 0))`
                )
                .pipe(
                  Effect.orDie,
                  Effect.andThen(
                    Effect.provideService(effect, InWorkspaceTransaction, true)
                  )
                )
            )
            .pipe(Effect.catchIf(SqlError.isSqlError, Effect.die));
        }),
    });
  })
);
