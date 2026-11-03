import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import type { UpdateUserPreferencesCommand } from "./commands.ts";
import { UserPreferencesRepository } from "./user-preferences-repository.ts";
import { UserPreferences } from "./user-preferences.ts";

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
      const transaction = yield* Transaction;

      return UserPreferencesOperations.of({
        update: Effect.fn("UserPreferencesOperations.update")(function* ({
          patch,
        }) {
          // A user who never chose anything has no stored preferences yet.
          const storedPreferences = yield* userPreferencesRepository.find;

          const preferences = Option.getOrElse(storedPreferences, () =>
            UserPreferences.make({})
          );

          return yield* userPreferencesRepository.upsert(
            UserPreferences.make({ ...preferences, ...patch })
          );
        }, transaction.run),
      });
    })
  );
}
