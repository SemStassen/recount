import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceMutation } from "./workspace-rpc.ts";

export const sendSupportMessageMutation = workspaceMutation(
  () => AppRpcClient.mutation("support/SendSupportMessage"),
  { reactivityKeys: () => [] }
);
