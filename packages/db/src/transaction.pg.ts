import { AfterCommit, Transaction, WorkspaceBusyError } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlError } from "effect/sql";

import { Database } from "./database.ts";
import { hasLockTimeout } from "./errors.ts";

const InWorkspaceTransaction = Context.Reference<boolean>(
  "@recount/db/InWorkspaceTransaction",
  { defaultValue: () => false }
);

// 2s for each lock wait keeps a contended push below the client's 10s push timeout; 30s bounds
// runaway statements and 10s bounds idle transactions holding the Workspace lock.
const lockTimeout = "2s";
const statementTimeout = "30s";
const idleInTransactionTimeout = "10s";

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

/** Runs work after the commit of the `Transaction` above, through the SQL client Drizzle runs on. */
export const afterCommitPgLayer = Layer.effect(
  AfterCommit,
  Effect.gen(function* () {
    const database = yield* Database;

    return AfterCommit.of({
      run: Effect.fnUntraced(function* (effect: Effect.Effect<void>) {
        if (!(yield* InWorkspaceTransaction)) {
          return yield* Effect.die(
            new Error("AfterCommit.run ran outside a transaction.")
          );
        }

        return yield* database.sqlClient.afterCommit(
          effect.pipe(
            Effect.catchCause((cause) =>
              Effect.logError(
                "Work after a committed transaction failed",
                cause
              )
            )
          )
        );
      }),
    });
  })
);
