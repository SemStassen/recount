import { Activity, ActivityNotFoundError } from "@recount/domain/activity";
import { ActivityId, AuthorizationError } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class ActivityRpcs extends RpcGroup.make(
  Rpc.make("activity/get", {
    payload: Schema.Struct({ id: ActivityId }),
    success: Activity,
    error: Schema.Union([AuthorizationError, ActivityNotFoundError]),
  }),
  Rpc.make("activity/list", {
    payload: Schema.Void,
    success: Schema.Array(Activity),
    error: AuthorizationError,
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
