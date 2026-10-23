import { UserPreferencesPatch } from "@recount/domain/identity";
import { UserPreferencesRpcs } from "@recount/protocol/rpc/v1";
import { UserPreferencesRepository } from "@recount/runtime-server/identity";
import { Effect, Schema } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";

export const UserPreferencesRpcHandlersLayer = UserPreferencesRpcs.toLayer({
  "v1/user-preferences/get": withUserExecution(
    Effect.fn("Rpc.UserPreferences.get")(function* () {
      const userPreferencesRepository = yield* UserPreferencesRepository;

      return yield* userPreferencesRepository.get;
    })
  ),
  "v1/user-preferences/update": withUserExecution(
    Effect.fn("Rpc.UserPreferences.update")(
      function* (payload) {
        const userPreferencesRepository = yield* UserPreferencesRepository;

        const patch =
          yield* Schema.decodeUnknownEffect(UserPreferencesPatch)(payload);

        return yield* userPreferencesRepository.update(patch);
      },
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
      })
    )
  ),
});
