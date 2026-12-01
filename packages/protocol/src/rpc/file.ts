import { CreateFileCommand } from "@recount/domain/file";
import { RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";
import { serverOnlyCommandRpc } from "./server-only-command-rpc.ts";

export class FileRpcs extends RpcGroup.make(
  serverOnlyCommandRpc(CreateFileCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
