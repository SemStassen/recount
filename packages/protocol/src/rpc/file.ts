import { CreateFileCommand } from "@recount/domain/file";
import { HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";
import { RpcGroup } from "effect/rpc";

import { workspaceActionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class FileRpcs extends RpcGroup.make(
  workspaceActionRpc(
    CreateFileCommand,
    Schema.Struct({ signedUploadUrl: HttpUrlString })
  )
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
