import { Transaction } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Layer, Effect } from "effect";
import { SqlError } from "effect/sql";

import { Database } from "./database.ts";

export const transactionPgLayer = Layer.effect(
  Transaction,
  Effect.gen(function* () {
    const database = yield* Database;

    const run = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      database.drizzle
        .transaction(() => effect)
        .pipe(Effect.catchIf(SqlError.isSqlError, Effect.die));

    return Transaction.of({
      run,
      runInWorkspace: (workspaceId) => (effect) =>
        run(
          database.drizzle
            .execute(
              sql`select pg_advisory_xact_lock(hashtextextended(${`workspace-write-order:${workspaceId}`}, 0))`
            )
            .pipe(Effect.orDie, Effect.andThen(effect))
        ),
    });
  })
);
