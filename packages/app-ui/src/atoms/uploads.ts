import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceMutation } from "./workspace-rpc.ts";

export const createUploadMutation = workspaceMutation(
  AppRpcClient.mutation("v1/upload/create"),
  {
    schema: Schema.Struct({ key: Schema.String, uploadUrl: Schema.String }),
    reactivityKeys: () => [],
  }
);
