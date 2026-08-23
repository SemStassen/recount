import type { WorkspaceId } from "@recount/kernel";

import { AppRpcClient } from "#/lib/services/rpc-client.ts";

export const getWorkspaceByIdQuery = (workspaceId: WorkspaceId) =>
  AppRpcClient.query("v1/workspace/get-by-id", { workspaceId });

export const listWorkspacesQuery = AppRpcClient.query(
  "v1/workspace/list",
  null
);

export const createWorkspaceMutation = AppRpcClient.mutation(
  "v1/workspace/create"
);
