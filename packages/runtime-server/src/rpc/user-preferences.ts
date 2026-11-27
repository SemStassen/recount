import { UserPreferencesRpcs } from "@recount/protocol/rpc/user-preferences";
import { Effect } from "effect";

import { UserPreferencesQueries } from "#capabilities/identity";
import { withUserExecution } from "#execution";

import { userCommandRpcHandler } from "./user-command-rpc-handler.ts";

export const userPreferencesRpcHandlersLayer = UserPreferencesRpcs.toLayer({
  "user-preferences/get": Effect.fn("Rpc.UserPreferences.get")(function* () {
    const userPreferencesQueries = yield* UserPreferencesQueries;

    return yield* userPreferencesQueries.get;
  }, withUserExecution),
  "identity/UpdateUserPreferences": userCommandRpcHandler,
});
