import { AppRpcClient } from "#/lib/services/rpc-client.ts";

export const createWorkspaceMutation = AppRpcClient.mutation(
  "v1/workspace/create"
);
