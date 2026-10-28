import { Workspace } from "@recount/domain/workspace";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

export const listWorkspacesQuery = rpcQuery("v1/workspace/list", {
  schema: Schema.Array(Workspace),
  reactivityKeys: workspacesReactivityKeys(),
})();

export const createWorkspaceMutation = rpcMutation(
  AppRpcClient.mutation("v1/workspace/create"),
  {
    schema: Workspace,
    reactivityKeys: workspacesReactivityKeys(),
  }
);

export const updateWorkspaceMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace/update"),
  {
    schema: Workspace,
    reactivityKeys: workspacesReactivityKeys,
  }
);

export const setWorkspaceAvatarMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace/set-avatar"),
  {
    schema: Workspace,
    reactivityKeys: workspacesReactivityKeys,
  }
);
