import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";

export const listWorkspacesQuery = rpcQuery("workspace/list", {
  reactivityKeys: workspacesReactivityKeys(),
})();

export const createWorkspaceMutation = rpcMutation(
  AppRpcClient.mutation("workspace/CreateWorkspace"),
  {
    reactivityKeys: workspacesReactivityKeys(),
  }
);
