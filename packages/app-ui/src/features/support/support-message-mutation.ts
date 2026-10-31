import { Schema } from "effect";

import { workspaceMutation } from "#atoms/workspace-rpc.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

export const sendSupportMessageMutation = workspaceMutation(
  AppRpcClient.mutation("v1/support/send-message"),
  { schema: Schema.Void, reactivityKeys: () => [] }
);
