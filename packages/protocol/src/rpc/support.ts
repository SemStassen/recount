import { SendSupportMessageCommand } from "@recount/domain/support";
import { RpcGroup } from "effect/rpc";

import { actionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class SupportRpcs extends RpcGroup.make(
  actionRpc(SendSupportMessageCommand)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
