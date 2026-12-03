import { Database, idempotentResponsesTable } from "@recount/db";
import { Effect } from "effect";

export const storedResponses = Effect.fnUntraced(function* () {
  const database = yield* Database;

  return yield* database.drizzle
    .select()
    .from(idempotentResponsesTable)
    .orderBy(
      idempotentResponsesTable.createdAt,
      idempotentResponsesTable.idempotencyKey
    )
    .execute();
});
