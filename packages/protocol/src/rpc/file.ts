import { CreateFileCommand } from "@recount/domain/file";
import { RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";
import { workspaceActionRpc } from "./workspace-action-rpc.ts";

export class FileRpcs extends RpcGroup.make(
  workspaceActionRpc(CreateFileCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
