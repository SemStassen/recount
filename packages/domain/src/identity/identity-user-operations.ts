import { makeUserOperation } from "@recount/kernel";
import type { UserOperationsOf } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import * as userCommands from "./user-commands.ts";
import { UserPreferencesRepository } from "./user-preferences-repository.ts";

export class IdentityUserOperations extends Context.Service<
  IdentityUserOperations,
  UserOperationsOf<typeof userCommands>
>()("@recount/domain/identity/IdentityUserOperations") {
  static readonly layer = Layer.effect(
    IdentityUserOperations,
    Effect.gen(function* () {
      const userPreferencesRepository = yield* UserPreferencesRepository;

      return IdentityUserOperations.of({
        "identity/UpdateUserPreferences": makeUserOperation(
          userCommands.UpdateUserPreferencesCommand,
          function* ({ patch }) {
            return yield* userPreferencesRepository.upsert(patch);
          }
        ),
      });
    })
  );
}
