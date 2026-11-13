import { UserPreferences } from "@recount/domain/identity";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { userPreferencesReactivityKeys } from "./reactivity-keys.ts";
import { routeLoaderIdleTtl, rpcMutation, rpcQuery } from "./rpc.ts";

export const getUserPreferencesQuery = rpcQuery("v1/user-preferences/get", {
  schema: UserPreferences,
  reactivityKeys: userPreferencesReactivityKeys(),
  idleTTL: routeLoaderIdleTtl,
})();

export const updateUserPreferencesMutation = rpcMutation(
  AppRpcClient.mutation("v1/user-preferences/update"),
  {
    schema: UserPreferences,
    reactivityKeys: userPreferencesReactivityKeys(),
  }
);
