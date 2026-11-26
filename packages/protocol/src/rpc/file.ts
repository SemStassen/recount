import { CreateFileCommand } from "@recount/domain/file";
import { RpcGroup } from "effect/rpc";

import { actionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class FileRpcs extends RpcGroup.make(actionRpc(CreateFileCommand))
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
