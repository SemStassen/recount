import { File } from "@recount/domain/file";
import { FileId, HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class FileRpcs extends RpcGroup.make(
  Rpc.make("file/create", {
    payload: Schema.Struct({
      contentType: File.fields.contentType,
    }),
    success: Schema.Struct({ id: FileId, signedUploadUrl: HttpUrlString }),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
