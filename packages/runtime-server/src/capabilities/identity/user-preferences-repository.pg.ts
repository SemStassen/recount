import { Database, userPreferencesTable } from "@recount/db";
import {
  UserPreferences,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { UserPreferencesRepository } from "@recount/domain/identity/ports";
import { UserActor } from "@recount/kernel";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const userPreferencesRepositoryPgLayer = Layer.effect(
  UserPreferencesRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const userActor = yield* UserActor;

    const upsertPreferences = SqlSchema.findOne({
      Request: UserPreferencesPatch,
      Result: UserPreferences,
      execute: (patch) =>
        database.drizzle
          .insert(userPreferencesTable)
          .values({ ...UserPreferences.make(patch), userId: userActor.userId })
          .onConflictDoUpdate({
            target: userPreferencesTable.userId,
            // `userId` keeps the update valid when the patch is empty.
            set: { ...patch, userId: userActor.userId },
          })
          .returning()
          .execute(),
    });

    return UserPreferencesRepository.of({
      upsert: Effect.fn("UserPreferencesRepository.upsert")(function* (patch) {
        return yield* upsertPreferences(patch).pipe(Effect.orDie);
      }),
    });
  })
);
