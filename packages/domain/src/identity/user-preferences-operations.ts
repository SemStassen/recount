import { Context, Effect, Layer } from "effect";

import type { UpdateUserPreferencesCommand } from "./commands.ts";
import { UserPreferencesRepository } from "./user-preferences-repository.ts";
import type { UserPreferences } from "./user-preferences.ts";

interface UserPreferencesOperationsShape {
  readonly update: (
    command: UpdateUserPreferencesCommand
  ) => Effect.Effect<UserPreferences>;
}

export class UserPreferencesOperations extends Context.Service<
  UserPreferencesOperations,
  UserPreferencesOperationsShape
>()("@recount/domain/identity/UserPreferencesOperations") {
  static readonly layer = Layer.effect(
    UserPreferencesOperations,
    Effect.gen(function* () {
      const userPreferencesRepository = yield* UserPreferencesRepository;

      return UserPreferencesOperations.of({
        update: Effect.fn("UserPreferencesOperations.update")(function* ({
          input: { patch },
        }) {
          return yield* userPreferencesRepository.upsert(patch);
        }),
      });
    })
  );
}
