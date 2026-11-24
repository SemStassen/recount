import type { UserCommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { UpdateUserPreferencesCommand } from "./commands.ts";
import { UserPreferencesRepository } from "./user-preferences-repository.ts";

interface UserPreferencesOperationsShape {
  readonly update: UserCommandOperation<typeof UpdateUserPreferencesCommand>;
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
          patch,
        }) {
          yield* userPreferencesRepository.upsert(patch);
        }),
      });
    })
  );
}
