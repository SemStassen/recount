import { AppRpcClient } from "#/lib/services/rpc-client.ts";

export const listWorkspacesQuery = AppRpcClient.query(
  "v1/workspace/list",
  null
);

export const createWorkspaceMutation = AppRpcClient.mutation(
  "v1/workspace/create"
);
