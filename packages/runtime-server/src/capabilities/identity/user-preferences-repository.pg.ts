import { Database, usersTable } from "@recount/db";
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

    const getPreferences = SqlSchema.findOne({
      Request: Schema.Void,
      Result: UserPreferences,
      execute: () =>
        database.drizzle
          .select({ weekStartsOn: usersTable.weekStartsOn })
          .from(usersTable)
          .where(eq(usersTable.id, user.userId))
          .limit(1)
          .for("update")
          .execute(),
    });

    const updatePreferences = SqlSchema.findOne({
      Request: UserPreferences,
      Result: UserPreferences,
      execute: (preferences) =>
        database.drizzle
          .update(usersTable)
          .set(preferences)
          .where(eq(usersTable.id, user.userId))
          .returning({ weekStartsOn: usersTable.weekStartsOn })
          .execute(),
    });

    // The session proves the user exists, so a missing row is a defect.
    return UserPreferencesRepository.of({
      get: getPreferences().pipe(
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
