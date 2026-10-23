import { Database, usersTable } from "@recount/db";
import {
  UserPreferences,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { UserActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface UserPreferencesRepositoryShape {
  readonly get: Effect.Effect<UserPreferences>;
  readonly update: (
    patch: UserPreferencesPatch
  ) => Effect.Effect<UserPreferences>;
}

/** Reads and writes the acting user's own preferences; no Workspace is involved. */
export class UserPreferencesRepository extends Context.Service<
  UserPreferencesRepository,
  UserPreferencesRepositoryShape
>()("@recount/identity/UserPreferencesRepository") {
  static readonly layer = Layer.effect(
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
            .execute(),
      });

      const updatePreferences = SqlSchema.findOne({
        Request: UserPreferencesPatch,
        Result: UserPreferences,
        execute: (patch) =>
          database.drizzle
            .update(usersTable)
            .set(patch)
            .where(eq(usersTable.id, user.userId))
            .returning({ weekStartsOn: usersTable.weekStartsOn })
            .execute(),
      });

      return UserPreferencesRepository.of({
        // The session proves the user exists, so a missing row is a defect.
        get: getPreferences().pipe(
          Effect.orDie,
          Effect.withSpan("UserPreferencesRepository.get")
        ),
        update: Effect.fn("UserPreferencesRepository.update")(
          function* (patch) {
            return yield* updatePreferences(patch).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
