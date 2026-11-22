import { UserPreferences } from "@recount/domain/identity";
import { Effect } from "effect";
import { Reactivity } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { userPreferencesReactivityKeys } from "./reactivity-keys.ts";
import { rpcQuery } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";

export const getUserPreferencesQuery = rpcQuery("v1/user-preferences/get", {
  schema: UserPreferences,
  reactivityKeys: userPreferencesReactivityKeys(),
})();

export const updateUserPreferencesMutation = Effect.fn(
  "updateUserPreferencesMutation"
)(function* (patch: RpcPayload<"v1/user-preferences/update">) {
  const appRpcClient = yield* AppRpcClient;

  yield* appRpcClient("v1/user-preferences/update", patch).pipe(
    Reactivity.mutation(userPreferencesReactivityKeys())
  );
});
