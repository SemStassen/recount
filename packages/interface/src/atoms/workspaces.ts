import { AppRpcClient, voidPayload } from "#/lib/services/rpc-client.ts";

export const listWorkspacesQuery = AppRpcClient.query(
  "v1/workspace/list",
  voidPayload
);

export const createWorkspaceMutation = AppRpcClient.mutation(
  "v1/workspace/create"
);
