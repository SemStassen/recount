import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { TooManyRequestsError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class SupportRpcs extends RpcGroup.make(
  Rpc.make("v1/support/send-message", {
    payload: Schema.Struct({ message: Schema.NonEmptyString }),
    success: Schema.Void,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
      TooManyRequestsError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
