import { SendSupportMessageCommand } from "@recount/domain/support";
import { TooManyRequestsError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class SupportRpcs extends RpcGroup.make(
  Rpc.make("support/send-message", {
    payload: SendSupportMessageCommand.fields.input,
    success: Schema.Void,
    error: TooManyRequestsError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
