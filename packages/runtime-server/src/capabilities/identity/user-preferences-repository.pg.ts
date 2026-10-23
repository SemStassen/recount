import { Database, userPreferencesTable } from "@recount/db";
import { UserPreferences } from "@recount/domain/identity";
import { UserPreferencesRepository } from "@recount/domain/identity/ports";
import { UserActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const UserPreferencesRepositoryPgLayer = Layer.effect(
  UserPreferencesRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const user = yield* UserActor;

    // A user who never chose anything has no row yet; store the defaults so the row can be locked.
    const ensurePreferences = SqlSchema.void({
      Request: UserPreferences,
      execute: (preferences) =>
        database.drizzle
          .insert(userPreferencesTable)
          .values({ userId: user.userId, ...preferences })
          .onConflictDoNothing({ target: userPreferencesTable.userId })
          .execute(),
    });

    const getPreferences = SqlSchema.findOne({
      Request: Schema.Void,
      Result: UserPreferences,
      execute: () =>
        database.drizzle
          .select({ weekStartsOn: userPreferencesTable.weekStartsOn })
          .from(userPreferencesTable)
          .where(eq(userPreferencesTable.userId, user.userId))
          .limit(1)
          .for("update")
          .execute(),
    });

    const updatePreferences = SqlSchema.findOne({
      Request: UserPreferences,
      Result: UserPreferences,
      execute: (preferences) =>
        database.drizzle
          .update(userPreferencesTable)
          .set(preferences)
          .where(eq(userPreferencesTable.userId, user.userId))
          .returning({ weekStartsOn: userPreferencesTable.weekStartsOn })
          .execute(),
    });

    // The session proves the user exists, so a missing row after ensuring it is a defect.
    return UserPreferencesRepository.of({
      get: ensurePreferences(UserPreferences.make({})).pipe(
        Effect.andThen(getPreferences()),
        Effect.orDie,
        Effect.withSpan("UserPreferencesRepository.get")
      ),
      update: Effect.fn("UserPreferencesRepository.update")(
        function* (preferences) {
          return yield* updatePreferences(preferences).pipe(Effect.orDie);
        }
      ),
    });
  })
);
