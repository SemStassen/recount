import { Activity, ActivityNotFoundError } from "@recount/domain/activity";
import { ActivityId } from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcActivity = Activity.annotate({ identifier: "RpcActivity" });

export class ActivityRpcs extends RpcGroup.make(
  Rpc.make("activity/get", {
    payload: Schema.Struct({ id: ActivityId }),
    success: RpcActivity,
    error: ActivityNotFoundError,
  }),
  Rpc.make("activity/list", {
    payload: Schema.Void,
    success: Schema.Array(RpcActivity),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
