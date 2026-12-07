import { IdentityRpcs } from "@recount/protocol/rpc/identity";
import { Effect } from "effect";

import {
  SessionOperations,
  UserPreferencesOperations,
  UserPreferencesQueries,
} from "#capabilities/identity";
import { withUserExecution } from "#execution";

export const identityRpcHandlersLayer = IdentityRpcs.toLayer({
  "identity/get-user-preferences": Effect.fn("Rpc.Identity.getUserPreferences")(
    function* () {
      const userPreferencesQueries = yield* UserPreferencesQueries;

      return yield* userPreferencesQueries.get;
    },
    withUserExecution
  ),
  "identity/update-user-preferences": Effect.fn(
    "Rpc.Identity.updateUserPreferences"
  )(function* ({ patch }) {
    const userPreferencesOperations = yield* UserPreferencesOperations;

    return yield* userPreferencesOperations.updateUserPreferences(patch);
  }, withUserExecution),
  "identity/set-last-active-workspace": Effect.fn(
    "Rpc.Identity.setLastActiveWorkspace"
  )(function* ({ workspaceId }) {
    const sessionOperations = yield* SessionOperations;

    return yield* sessionOperations.setLastActiveWorkspace(workspaceId);
  }, withUserExecution),
});
