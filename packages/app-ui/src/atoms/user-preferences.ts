import { userPreferencesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";

export const getUserPreferencesQuery = rpcQuery(
  "identity/get-user-preferences",
  {
    reactivityKeys: userPreferencesReactivityKeys(),
  }
)();

export const updateUserPreferencesMutation = rpcMutation(
  "identity/UpdateUserPreferences",
  { reactivityKeys: userPreferencesReactivityKeys() }
);
