import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import type { RpcSuccess } from "./rpc.ts";

export type WorkspaceView = RpcSuccess<"v1/workspace/create">;

export const listWorkspacesQuery = rpcQuery("v1/workspace/list", {
  reactivityKeys: workspacesReactivityKeys(),
})();

export const createWorkspaceMutation = rpcMutation(
  AppRpcClient.mutation("v1/workspace/create"),
  {
    reactivityKeys: workspacesReactivityKeys(),
  }
);
