import { userPreferencesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";

export const getUserPreferencesQuery = rpcQuery("user-preferences/get", {
  reactivityKeys: userPreferencesReactivityKeys(),
})();

export const updateUserPreferencesMutation = rpcMutation(
  "identity/UpdateUserPreferences",
  { reactivityKeys: userPreferencesReactivityKeys() }
);
