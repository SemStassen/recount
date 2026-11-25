import { Transaction, WorkspaceBusyError } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlError } from "effect/sql";

import { Database } from "./database.ts";
import { isLockTimeoutError } from "./errors.ts";

const InWorkspaceTransaction = Context.Reference<boolean>(
  "@recount/db/InWorkspaceTransaction",
  { defaultValue: () => false }
);

// 5s bounds lock contention below the client's 10s push timeout so busy writes retry cleanly;
// 30s bounds runaway statements inside a locked Workspace transaction.
const defaultLockTimeout = "5s";
const defaultStatementTimeout = "30s";

export const makeTransactionPgLayer = ({
  lockTimeout = defaultLockTimeout,
  statementTimeout = defaultStatementTimeout,
}: {
  readonly lockTimeout?: string;
  readonly statementTimeout?: string;
} = {}) =>
  Layer.effect(
    Transaction,
    Effect.gen(function* () {
      const database = yield* Database;

      return Transaction.of({
        withTransaction: (workspaceId) =>
          Effect.fnUntraced(function* <A, E, R>(
            effect: Effect.Effect<A, E, R>
          ) {
            if (yield* InWorkspaceTransaction) {
              return yield* Effect.die(
                new Error(
                  "Transaction.withTransaction ran inside another transaction."
                )
              );
            }

            return yield* database.drizzle
              .transaction(() =>
                Effect.gen(function* () {
                  yield* database.drizzle
                    .execute(
                      sql`select set_config('lock_timeout', ${lockTimeout}, true), set_config('statement_timeout', ${statementTimeout}, true)`
                    )
                    .pipe(Effect.orDie);

                  yield* database.drizzle
                    .execute(
                      sql`select pg_advisory_xact_lock(hashtextextended(${`workspace-write-order:${workspaceId}`}, 0))`
                    )
                    .pipe(
                      Effect.catch((error) =>
                        isLockTimeoutError(error)
                          ? Effect.fail(new WorkspaceBusyError())
                          : Effect.die(error)
                      )
                    );

                  return yield* Effect.provideService(
                    effect,
                    InWorkspaceTransaction,
                    true
                  );
                })
              )
              .pipe(Effect.catchIf(SqlError.isSqlError, Effect.die));
          }),
      });
    })
  );

export const transactionPgLayer = makeTransactionPgLayer();
