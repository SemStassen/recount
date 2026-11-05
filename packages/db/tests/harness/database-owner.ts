import { sql } from "drizzle-orm";
import { Effect } from "effect";

import { Database } from "../../src/database.ts";

/**
 * Runs an effect as the database owner, which bypasses row-level security, so
 * a test can inspect the rows of every Workspace. Both test databases connect
 * as a superuser and switch to the application role.
 */
export const asDatabaseOwner = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>
) {
  const database = yield* Database;

  return yield* database.drizzle.transaction(() =>
    database.drizzle
      .execute(sql`set local role none`)
      .pipe(Effect.orDie, Effect.andThen(effect))
  );
});
