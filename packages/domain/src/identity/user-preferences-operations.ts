import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { UserPreferencesRepository } from "./user-preferences-repository.ts";
import { UserPreferences, updateUserPreferences } from "./user-preferences.ts";
import type { UserPreferencesPatch } from "./user-preferences.ts";

interface UserPreferencesOperationsShape {
  readonly update: (
    patch: UserPreferencesPatch
  ) => Effect.Effect<UserPreferences>;
}

export class UserPreferencesOperations extends Context.Service<
  UserPreferencesOperations,
  UserPreferencesOperationsShape
>()("@recount/identity/UserPreferencesOperations") {
  static readonly layer = Layer.effect(
    UserPreferencesOperations,
    Effect.gen(function* () {
      const userPreferencesRepository = yield* UserPreferencesRepository;
      const transaction = yield* Transaction;

      return UserPreferencesOperations.of({
        update: Effect.fn("UserPreferencesOperations.update")(
          function* (patch) {
            return yield* transaction.run(
              Effect.gen(function* () {
                // A user who never chose anything has no stored preferences yet.
                const preferences = Option.getOrElse(
                  yield* userPreferencesRepository.find,
                  () => UserPreferences.make({})
                );

                return yield* userPreferencesRepository.upsert(
                  updateUserPreferences(preferences, patch)
                );
              })
            );
          }
        ),
      });
    })
  );
}
