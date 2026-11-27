import { commandLogTable, Database } from "@recount/db";
import { Effect } from "effect";

export const loggedCommands = Effect.fnUntraced(function* () {
  const database = yield* Database;

  return yield* database.drizzle
    .select()
    .from(commandLogTable)
    .orderBy(commandLogTable.seq)
    .execute();
});
