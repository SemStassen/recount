import { Effect } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { RpcPayload } from "./rpc.ts";

export const listWorkspacesQuery = rpcQuery("workspace/list", {
  reactivityKeys: workspacesReactivityKeys(),
})();

export const createWorkspaceMutation = rpcMutation(
  (payload: RpcPayload<"workspace/CreateWorkspace">, options) =>
    Effect.gen(function* () {
      const appRpcClient = yield* AppRpcClient;

      return yield* appRpcClient("workspace/CreateWorkspace", payload, options);
    }),
  {
    reactivityKeys: workspacesReactivityKeys(),
  }
);
