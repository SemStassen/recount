import { CreateFileCommand } from "@recount/domain/file";
import { HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class FileRpcs extends RpcGroup.make(
  Rpc.make(CreateFileCommand.tag, {
    payload: CreateFileCommand,
    success: Schema.Struct({ signedUploadUrl: HttpUrlString }),
    error: CreateFileCommand.error,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
