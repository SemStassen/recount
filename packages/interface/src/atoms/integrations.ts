import type { WorkspaceId } from "@recount/kernel";

import { AppRpcClient, voidPayload } from "#/lib/services/rpc-client.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

import { workspaceRpcMutation } from "./workspace-rpc-mutation.ts";

export const createIntegrationMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/integration/create")
);

export const deleteIntegrationMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/integration/delete")
);

export const listIntegrationsQuery = (workspaceId: WorkspaceId) => {
  const rpc = workspaceRpc(workspaceId);

  return AppRpcClient.query("v1/integration/list", voidPayload, {
    headers: rpc.headers,
    reactivityKeys: rpc.reactivityKeys([]),
  });
};
