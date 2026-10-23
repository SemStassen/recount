import { Database, userPreferencesTable } from "@recount/db";
import { UserPreferences } from "@recount/domain/identity";
import { UserActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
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

      const findPreferences = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: UserPreferences,
        execute: () =>
          database.drizzle
            .select({ weekStartsOn: userPreferencesTable.weekStartsOn })
            .from(userPreferencesTable)
            .where(eq(userPreferencesTable.userId, user.userId))
            .limit(1)
            .execute(),
      });

      return UserPreferencesQueries.of({
        // A user who never chose anything has no row and sees the defaults.
        get: findPreferences().pipe(
          Effect.orDie,
          Effect.map(Option.getOrElse(() => UserPreferences.make({}))),
          Effect.withSpan("UserPreferencesQueries.get")
        ),
      });
    })
  );
}
