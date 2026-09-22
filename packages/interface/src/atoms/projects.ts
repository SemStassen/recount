import type { WorkspaceId } from "@recount/kernel";

import { AppRpcClient, voidPayload } from "#/lib/services/rpc-client.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

import { workspaceRpcMutation } from "./workspace-rpc-mutation.ts";

export const createProjectMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/project/create")
);

export const updateProjectMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/project/update")
);

export const deleteProjectMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/project/delete")
);

export const listProjectsQuery = (workspaceId: WorkspaceId) => {
  const rpc = workspaceRpc(workspaceId);

  return AppRpcClient.query("v1/project/list", voidPayload, {
    headers: rpc.headers,
    reactivityKeys: rpc.reactivityKeys([]),
  });
};
