import { Schema } from "effect";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";

import { workspaceMutation } from "./workspace-rpc.ts";

export const sendSupportMessageMutation = workspaceMutation(
  AppRpcClient.mutation("v1/support/send-message"),
  { schema: Schema.Void, reactivityKeys: () => [] }
);
