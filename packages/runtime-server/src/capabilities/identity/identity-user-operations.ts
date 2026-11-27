import { UserPreferencesRepository } from "@recount/domain/identity/ports";
import * as userCommands from "@recount/domain/identity/user-commands";
import { makeUserOperation } from "@recount/kernel";
import type { UserOperationsOf } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

export class IdentityUserOperations extends Context.Service<
  IdentityUserOperations,
  UserOperationsOf<typeof userCommands>
>()("@recount/runtime-server/identity/IdentityUserOperations") {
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
