import { ActivityId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { ActivityInUseError, ActivityNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Activity = Schema.Struct({
  id: ActivityId,
  name: Schema.String,
  archivedAt: Schema.NullOr(Schema.DateTimeUtc),
}).annotate({ identifier: "RpcV1Activity" });

export class ActivityRpcs extends RpcGroup.make(
  Rpc.make("v1/activity/create", {
    payload: Schema.Struct({
      id: Schema.optionalKey(ActivityId),
      name: Schema.String,
    }),
    success: Activity,
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/activity/update", {
    payload: Schema.Struct({
      id: ActivityId,
      patch: Schema.Struct({
        name: Schema.optionalKey(Schema.String),
      }),
    }),
    success: Activity,
    error: Schema.Union([
      ActivityNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/activity/archive", {
    payload: Schema.Struct({ id: ActivityId }),
    success: Activity,
    error: Schema.Union([
      ActivityNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/activity/unarchive", {
    payload: Schema.Struct({ id: ActivityId }),
    success: Activity,
    error: Schema.Union([
      ActivityNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/activity/delete", {
    payload: Schema.Struct({ id: ActivityId }),
    success: Schema.Void,
    error: Schema.Union([
      ActivityInUseError,
      ActivityNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/activity/get", {
    payload: Schema.Struct({ id: ActivityId }),
    success: Activity,
    error: Schema.Union([
      ActivityNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/activity/list", {
    payload: Schema.Void,
    success: Schema.Array(Activity),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
