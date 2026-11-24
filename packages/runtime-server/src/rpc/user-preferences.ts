import { UserPreferencesOperations } from "@recount/domain/identity/operations";
import { UserPreferencesRpcs } from "@recount/protocol/rpc/user-preferences";
import { Effect } from "effect";

import { UserPreferencesQueries } from "#capabilities/identity";
import { withUserExecution } from "#execution";

export const userPreferencesRpcHandlersLayer = UserPreferencesRpcs.toLayer({
  "user-preferences/get": Effect.fn("Rpc.UserPreferences.get")(function* () {
    const userPreferencesQueries = yield* UserPreferencesQueries;

    return yield* userPreferencesQueries.get;
  }, withUserExecution),
  "identity/UpdateUserPreferences": Effect.fn("Rpc.UserPreferences.update")(
    function* (command) {
      const userPreferencesOperations = yield* UserPreferencesOperations;

      return yield* userPreferencesOperations.update(command);
    },
    withUserExecution
  ),
});
