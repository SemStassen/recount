import { Effect } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { userPreferencesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";

export const getUserPreferencesQuery = rpcQuery("user-preferences/get", {
  reactivityKeys: userPreferencesReactivityKeys(),
})();

export const updateUserPreferencesMutation = rpcMutation(
  (payload: RpcPayload<"identity/UpdateUserPreferences">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient(
        "identity/UpdateUserPreferences",
        payload,
        options
      );
    }),
  {
    reactivityKeys: userPreferencesReactivityKeys(),
  }
);
