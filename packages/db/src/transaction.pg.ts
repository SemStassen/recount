import { Transaction } from "@recount/kernel";
import { Layer, Effect } from "effect";
import * as SqlError from "effect/sql/SqlError";

import { Database } from "./database.ts";

export const TransactionPgLayer = Layer.effect(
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
