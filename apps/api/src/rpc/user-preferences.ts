import {
  UpdateUserPreferencesCommand,
  UserPreferencesOperations,
  UserPreferencesPatch,
} from "@recount/domain/identity";
import { UserPreferencesRpcs } from "@recount/protocol/rpc/v1";
import { UserPreferencesQueries } from "@recount/runtime-server/identity";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";

export const UserPreferencesRpcHandlersLayer = UserPreferencesRpcs.toLayer({
  "v1/user-preferences/get": withUserExecution(
    Effect.fn("Rpc.UserPreferences.get")(function* () {
      const userPreferencesQueries = yield* UserPreferencesQueries;

      return yield* userPreferencesQueries.get;
    })
  ),
  "v1/user-preferences/update": withUserExecution(
    Effect.fn("Rpc.UserPreferences.update")(
      function* (payload) {
        const userPreferencesOperations = yield* UserPreferencesOperations;

        const command = yield* UpdateUserPreferencesCommand.makeEffect({
          patch: yield* Schema.decodeEffect(UserPreferencesPatch)(payload),
        });

        return yield* userPreferencesOperations.update(command.patch);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
      })
    )
  ),
});
