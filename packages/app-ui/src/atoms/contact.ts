import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceMutation } from "./workspace-rpc.ts";

export const sendContactMessageMutation = workspaceMutation(
  AppRpcClient.mutation("v1/contact/send"),
  { schema: Schema.Void, reactivityKeys: () => [] }
);
