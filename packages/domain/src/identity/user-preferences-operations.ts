import { makeUserCommandOperation } from "@recount/kernel";
import type { UserCommandOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import * as userCommands from "./user-commands.ts";
import { UserPreferencesRepository } from "./user-preferences-repository.ts";

export class UserPreferencesOperations extends Context.Service<
  UserPreferencesOperations,
  UserCommandOperations<typeof userCommands>
>()("@recount/domain/identity/UserPreferencesOperations") {
  static readonly layer = Layer.effect(
    UserPreferencesOperations,
    Effect.gen(function* () {
      const userPreferencesRepository = yield* UserPreferencesRepository;

      return UserPreferencesOperations.of({
        "identity/UpdateUserPreferences": makeUserCommandOperation(
          userCommands.UpdateUserPreferencesCommand,
          Effect.fnUntraced(function* ({ patch }) {
            return yield* userPreferencesRepository.upsert(patch);
          })
        ),
      });
    })
  );
}
