import { Transaction } from "@recount/kernel";
import { Layer, Effect } from "effect";
import { SqlError } from "effect/sql";

import { Database } from "./database.ts";

export const transactionPgLayer = Layer.effect(
  Transaction,
  Effect.gen(function* () {
    const database = yield* Database;

    return Transaction.of({
      run: (effect) =>
        database.drizzle
          .transaction(() => effect)
          .pipe(Effect.catchIf(SqlError.isSqlError, Effect.die)),
    });
  })
);
