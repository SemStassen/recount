import { Database, userPreferencesTable } from "@recount/db";
import { UserPreferences } from "@recount/domain/identity";
import { UserPreferencesRepository } from "@recount/domain/identity/ports";
import { UserActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const userPreferencesRepositoryPgLayer = Layer.effect(
  UserPreferencesRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const userActor = yield* UserActor;

    const findPreferences = SqlSchema.findOneOption({
      Request: Schema.Void,
      Result: UserPreferences,
      execute: () =>
        database.drizzle
          .select({
            weekStartsOn: userPreferencesTable.weekStartsOn,
            clockFormat: userPreferencesTable.clockFormat,
          })
          .from(userPreferencesTable)
          .where(eq(userPreferencesTable.userId, userActor.userId))
          .limit(1)
          .for("no key update")
          .execute(),
    });

    const upsertPreferences = SqlSchema.findOne({
      Request: UserPreferences,
      Result: UserPreferences,
      execute: (preferences) =>
        database.drizzle
          .insert(userPreferencesTable)
          .values({ userId: userActor.userId, ...preferences })
          .onConflictDoUpdate({
            target: userPreferencesTable.userId,
            set: preferences,
          })
          .returning({
            weekStartsOn: userPreferencesTable.weekStartsOn,
            clockFormat: userPreferencesTable.clockFormat,
          })
          .execute(),
    });

    return UserPreferencesRepository.of({
      find: findPreferences().pipe(
        Effect.orDie,
        Effect.withSpan("UserPreferencesRepository.find")
      ),
      upsert: Effect.fn("UserPreferencesRepository.upsert")(
        function* (preferences) {
          return yield* upsertPreferences(preferences).pipe(Effect.orDie);
        }
      ),
    });
  })
);
