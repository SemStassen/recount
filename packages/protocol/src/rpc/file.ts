import { CreateFileCommand } from "@recount/domain/file";
import { RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";
import { workspaceServerOnlyCommandRpc } from "./workspace-server-only-command-rpc.ts";

export class FileRpcs extends RpcGroup.make(
  workspaceServerOnlyCommandRpc(CreateFileCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
