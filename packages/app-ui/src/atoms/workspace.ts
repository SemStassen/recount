import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";

export const listWorkspacesQuery = rpcQuery("v1/workspace/list", {
  reactivityKeys: workspacesReactivityKeys(),
})();

export const createWorkspaceMutation = rpcMutation(
  AppRpcClient.mutation("v1/workspace/create"),
  {
    reactivityKeys: workspacesReactivityKeys(),
  }
);
