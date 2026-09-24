import type { ClientId, WorkspaceId } from "@recount/kernel";

import { AppRpcClient, voidPayload } from "#/lib/services/rpc-client.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

import { workspaceRpcMutation } from "./workspace-rpc-mutation.ts";

export const createClientMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/client/create")
);

export const updateClientMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/client/update")
);

export const archiveClientMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/client/archive")
);

export const unarchiveClientMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/client/unarchive")
);

export const deleteClientMutation = workspaceRpcMutation(
  AppRpcClient.mutation("v1/client/delete")
);

export const listClientsQuery = (workspaceId: WorkspaceId) => {
  const rpc = workspaceRpc(workspaceId);

  return AppRpcClient.query("v1/client/list", voidPayload, {
    headers: rpc.headers,
    reactivityKeys: rpc.reactivityKeys([]),
  });
};

export const getClientQuery = (workspaceId: WorkspaceId, id: ClientId) => {
  const rpc = workspaceRpc(workspaceId);

  return AppRpcClient.query(
    "v1/client/get",
    { id },
    {
      headers: rpc.headers,
      reactivityKeys: rpc.reactivityKeys([]),
    }
  );
};
