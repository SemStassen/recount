import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { TooManyRequestsError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class SupportRpcs extends RpcGroup.make(
  Rpc.make("support/send-message", {
    payload: Schema.Struct({ message: Schema.NonEmptyString }),
    success: Schema.Void,
    error: TooManyRequestsError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
