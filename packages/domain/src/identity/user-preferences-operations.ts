import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { UserPreferencesRepository } from "./user-preferences-repository.ts";
import { updateUserPreferences } from "./user-preferences.ts";
import type {
  UserPreferences,
  UserPreferencesPatch,
} from "./user-preferences.ts";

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
                const preferences = yield* userPreferencesRepository.get;

                return yield* userPreferencesRepository.update(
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
