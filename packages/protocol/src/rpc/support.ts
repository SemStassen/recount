import { SendSupportMessageCommand } from "@recount/domain/support";
import { RpcGroup } from "effect/rpc";

import { workspaceActionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class SupportRpcs extends RpcGroup.make(
  workspaceActionRpc(SendSupportMessageCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
