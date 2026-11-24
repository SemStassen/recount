import { CreateFileCommand } from "@recount/domain/file";
import { HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";
import { RpcGroup } from "effect/rpc";

import { commandRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class FileRpcs extends RpcGroup.make(
  commandRpc(
    CreateFileCommand,
    Schema.Struct({ signedUploadUrl: HttpUrlString })
  )
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
