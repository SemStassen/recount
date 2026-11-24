import { SendSupportMessageCommand } from "@recount/domain/support";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class SupportRpcs extends RpcGroup.make(
  Rpc.make(SendSupportMessageCommand.tag, {
    payload: SendSupportMessageCommand,
    success: Schema.Void,
    error: SendSupportMessageCommand.error,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
