import { CreateFileCommand } from "@recount/domain/file";
import { commandRejections, FileId, HttpUrlString } from "@recount/kernel";
import { Schema, Struct } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class FileRpcs extends RpcGroup.make(
  Rpc.make("file/create", {
    payload: Schema.Struct(
      Struct.omit(CreateFileCommand.fields.input.fields, ["id"])
    ),
    success: Schema.Struct({ id: FileId, signedUploadUrl: HttpUrlString }),
    error: Schema.Union(commandRejections(CreateFileCommand)),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
