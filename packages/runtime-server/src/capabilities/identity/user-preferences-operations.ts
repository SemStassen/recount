import type {
  UserPreferences,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { Context, Effect, Layer } from "effect";

import { UserPreferencesRepository } from "./user-preferences-repository.ts";

interface UserPreferencesOperationsShape {
  readonly updateUserPreferences: (
    patch: UserPreferencesPatch
  ) => Effect.Effect<UserPreferences>;
}

export class UserPreferencesOperations extends Context.Service<
  UserPreferencesOperations,
  UserPreferencesOperationsShape
>()("@recount/runtime-server/identity/UserPreferencesOperations") {
  static readonly layer = Layer.effect(
    UserPreferencesOperations,
    Effect.gen(function* () {
      const userPreferencesRepository = yield* UserPreferencesRepository;

      return UserPreferencesOperations.of({
        updateUserPreferences: Effect.fn(
          "UserPreferencesOperations.updateUserPreferences"
        )(function* (patch) {
          return yield* userPreferencesRepository.upsert(patch);
        }),
      });
    })
  );
}
