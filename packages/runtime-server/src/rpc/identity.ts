import { IdentityRpcs } from "@recount/protocol/rpc/identity";
import { Effect } from "effect";

import { UserPreferencesQueries } from "#capabilities/identity";
import { withUserExecution } from "#execution";

import { userCommandRpcHandler } from "./user-command-rpc-handler.ts";

export const identityRpcHandlersLayer = IdentityRpcs.toLayer({
  "identity/get-user-preferences": Effect.fn("Rpc.Identity.getUserPreferences")(
    function* () {
      const userPreferencesQueries = yield* UserPreferencesQueries;

      return yield* userPreferencesQueries.get;
    },
    withUserExecution
  ),
  "identity/UpdateUserPreferences": userCommandRpcHandler,
});
