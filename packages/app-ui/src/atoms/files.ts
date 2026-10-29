import { FileId, HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceMutation } from "./workspace-rpc.ts";

export const createFileMutation = workspaceMutation(
  AppRpcClient.mutation("v1/file/create"),
  {
    schema: Schema.Struct({ id: FileId, signedUploadUrl: HttpUrlString }),
    reactivityKeys: () => [],
  }
);
