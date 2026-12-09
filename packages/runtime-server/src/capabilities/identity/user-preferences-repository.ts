import { Database, userPreferencesTable } from "@recount/db";
import {
  UserPreferences,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { UserActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

interface UserPreferencesRepositoryShape {
  readonly upsert: (
    patch: UserPreferencesPatch
  ) => Effect.Effect<UserPreferences>;
}

export class UserPreferencesRepository extends Context.Service<
  UserPreferencesRepository,
  UserPreferencesRepositoryShape
>()("@recount/runtime-server/identity/UserPreferencesRepository") {
  static readonly layer = Layer.effect(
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
            .values({
              ...UserPreferences.make(patch),
              userId: userActor.userId,
            })
            .onConflictDoUpdate({
              target: userPreferencesTable.userId,
              // `userId` keeps the update valid when the patch is empty.
              set: { ...patch, userId: userActor.userId },
            })
            .returning()
            .execute(),
      });

      return UserPreferencesRepository.of({
        upsert: Effect.fn("UserPreferencesRepository.upsert")(
          function* (patch) {
            return yield* upsertPreferences(patch).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
