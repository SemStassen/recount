import { FileId, HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class FileRpcs extends RpcGroup.make(
  Rpc.make("v1/file/create", {
    payload: Schema.Struct({
      contentType: Schema.Literals(["image/png", "image/webp"]),
    }),
    success: Schema.Struct({ id: FileId, signedUploadUrl: HttpUrlString }),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
