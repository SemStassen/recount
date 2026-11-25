import { SendSupportMessageCommand } from "@recount/domain/support";
import { Schema } from "effect";
import { RpcGroup } from "effect/rpc";

import { actionRpc } from "./command-rpc.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class SupportRpcs extends RpcGroup.make(
  actionRpc(SendSupportMessageCommand, Schema.Void)
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
