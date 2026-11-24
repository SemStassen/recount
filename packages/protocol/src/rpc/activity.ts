import { Activity, ActivityNotFoundError } from "@recount/domain/activity";
import { ActivityId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class ActivityRpcs extends RpcGroup.make(
  Rpc.make("activity/get", {
    payload: Schema.Struct({ activityId: ActivityId }),
    success: Activity,
    error: ActivityNotFoundError,
  }),
  Rpc.make("activity/list", {
    payload: Schema.Void,
    success: Schema.Array(Activity),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
