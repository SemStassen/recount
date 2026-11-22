import { Activity } from "@recount/domain/activity";
import { ActivityId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { ActivityNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const RpcActivity = Activity.annotate({ identifier: "RpcActivity" });

export class ActivityRpcs extends RpcGroup.make(
  Rpc.make("activity/get", {
    payload: Schema.Struct({ id: ActivityId }),
    success: RpcActivity,
    error: Schema.Union([
      ActivityNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("activity/list", {
    payload: Schema.Void,
    success: Schema.Array(RpcActivity),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
