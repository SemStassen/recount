import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { TimeEntryNotFoundError } from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Timer = Schema.TaggedStruct("Timer", {
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  startedAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1Timer" });

const CompletedTimeEntry = Schema.TaggedStruct("CompletedTimeEntry", {
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1CompletedTimeEntry" });

const TimeEntryTotal = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  duration: Schema.DurationFromMillis,
  timeEntryCount: Schema.Int,
}).annotate({ identifier: "RpcV1TimeEntryTotal" });

export class TimeTrackingRpcs extends RpcGroup.make(
  Rpc.make("v1/time-tracking/find-active-timer", {
    payload: Schema.Void,
    success: Schema.NullOr(Timer),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/get-time-entry", {
    payload: Schema.Struct({
      id: TimeEntryId,
    }),
    success: CompletedTimeEntry,
    error: Schema.Union([
      TimeEntryNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/list-time-entries", {
    payload: Schema.Void,
    success: Schema.Array(CompletedTimeEntry),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/list-time-entry-totals", {
    payload: Schema.Struct({
      start: Schema.DateTimeUtc,
      end: Schema.DateTimeUtc,
    }),
    success: Schema.Array(TimeEntryTotal),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
