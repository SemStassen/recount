import { Database, usersTable } from "@recount/db";
import { UserPreferences } from "@recount/domain/identity";
import { UserActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface UserPreferencesQueriesShape {
  readonly get: Effect.Effect<UserPreferences>;
}

export class UserPreferencesQueries extends Context.Service<
  UserPreferencesQueries,
  UserPreferencesQueriesShape
>()("@recount/runtime-server/UserPreferencesQueries") {
  static readonly layer = Layer.effect(
    UserPreferencesQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const user = yield* UserActor;

      const getPreferences = SqlSchema.findOne({
        Request: Schema.Void,
        Result: UserPreferences,
        execute: () =>
          database.drizzle
            .select({ weekStartsOn: usersTable.weekStartsOn })
            .from(usersTable)
            .where(eq(usersTable.id, user.userId))
            .limit(1)
            .execute(),
      });

      return UserPreferencesQueries.of({
        // The session proves the user exists, so a missing row is a defect.
        get: getPreferences().pipe(
          Effect.orDie,
          Effect.withSpan("UserPreferencesQueries.get")
        ),
      });
    })
  );
}
