import { Transaction, WorkspaceBusyError } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlError } from "effect/sql";

import { Database } from "./database.ts";
import { hasLockTimeout } from "./errors.ts";

const InWorkspaceTransaction = Context.Reference<boolean>(
  "@recount/db/InWorkspaceTransaction",
  { defaultValue: () => false }
);

// 5s per Command bounds single-Command lock contention below the client's 10s push timeout;
// 30s bounds runaway statements and 10s bounds idle transactions holding the Workspace lock.
const defaultLockTimeout = "5s";
const statementTimeout = "30s";
const idleInTransactionTimeout = "10s";

export const makeTransactionPgLayer = ({
  lockTimeout = defaultLockTimeout,
}: {
  readonly lockTimeout?: string;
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
                      sql`select set_config('lock_timeout', ${lockTimeout}, true), set_config('statement_timeout', ${statementTimeout}, true), set_config('idle_in_transaction_session_timeout', ${idleInTransactionTimeout}, true)`
                    )
                    .pipe(Effect.orDie);

                  yield* database.drizzle
                    .execute(
                      sql`select pg_advisory_xact_lock(hashtextextended(${`workspace-write-order:${workspaceId}`}, 0))`
                    )
                    .pipe(Effect.orDie);

                  return yield* Effect.provideService(
                    effect,
                    InWorkspaceTransaction,
                    true
                  );
                })
              )
              .pipe(
                Effect.catchIf(SqlError.isSqlError, Effect.die),
                Effect.catchCauseIf(hasLockTimeout, () =>
                  Effect.fail(new WorkspaceBusyError())
                )
              );
          }),
      });
    })
  );

export const transactionPgLayer = makeTransactionPgLayer();
