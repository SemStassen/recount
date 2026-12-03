import { userPreferencesReactivityKeys } from "./reactivity-keys.ts";
import { userRequest, userQuery } from "./rpc.ts";

export const getUserPreferencesQuery = userQuery(
  "identity/get-user-preferences",
  {
    reactivityKeys: userPreferencesReactivityKeys(),
  }
)();

export const updateUserPreferencesRequest = userRequest(
  "identity/update-user-preferences",
  { reactivityKeys: userPreferencesReactivityKeys() }
);
