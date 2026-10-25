import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import {
  ActivityNotFoundError,
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  InvalidTimeEntryIntervalError,
  NoActiveTimerError,
  ProjectNotFoundError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
} from "./errors.ts";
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
  Rpc.make("v1/time-tracking/start-timer", {
    payload: Schema.Struct({
      id: Schema.optionalKey(TimeEntryId),
      projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
      activityId: Schema.optionalKey(Schema.NullOr(ActivityId)),
      startedAt: Schema.DateTimeUtc,
    }),
    success: Timer,
    error: Schema.Union([
      TimerAlreadyRunningError,
      ProjectNotFoundError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/stop-timer", {
    payload: Schema.Struct({
      id: TimeEntryId,
      stoppedAt: Schema.DateTimeUtc,
    }),
    success: CompletedTimeEntry,
    error: Schema.Union([
      TimeEntryNotFoundError,
      TimerExpectedError,
      NoActiveTimerError,
      InvalidTimeEntryIntervalError,
      HttpApiError.Forbidden,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/create-time-entry", {
    payload: Schema.Struct({
      id: Schema.optionalKey(TimeEntryId),
      projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
      activityId: Schema.optionalKey(Schema.NullOr(ActivityId)),
      startedAt: Schema.DateTimeUtc,
      stoppedAt: Schema.DateTimeUtc,
    }),
    success: CompletedTimeEntry,
    error: Schema.Union([
      InvalidTimeEntryIntervalError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      ProjectNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/update-time-entry", {
    payload: Schema.Struct({
      id: TimeEntryId,
      patch: Schema.Struct({
        projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
        activityId: Schema.optionalKey(Schema.NullOr(ActivityId)),
        startedAt: Schema.optionalKey(Schema.DateTimeUtc),
        stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
      }),
    }),
    success: CompletedTimeEntry,
    error: Schema.Union([
      TimeEntryNotFoundError,
      CompletedTimeEntryExpectedError,
      InvalidTimeEntryIntervalError,
      ProjectNotFoundError,
      ActivityNotFoundError,
      ActivityNotAssignableError,
      HttpApiError.Forbidden,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/delete-time-entry", {
    payload: Schema.Struct({ id: TimeEntryId }),
    success: Schema.Void,
    error: Schema.Union([
      TimeEntryNotFoundError,
      HttpApiError.Forbidden,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/split-time-entry", {
    payload: Schema.Struct({
      id: TimeEntryId,
      at: Schema.DateTimeUtc,
      secondId: Schema.optionalKey(TimeEntryId),
    }),
    success: Schema.Tuple([CompletedTimeEntry, CompletedTimeEntry]),
    error: Schema.Union([
      TimeEntryNotFoundError,
      CompletedTimeEntryExpectedError,
      InvalidTimeEntryIntervalError,
      HttpApiError.Forbidden,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/merge-time-entries", {
    payload: Schema.Struct({ id: TimeEntryId, otherId: TimeEntryId }),
    success: CompletedTimeEntry,
    error: Schema.Union([
      TimeEntryNotFoundError,
      CompletedTimeEntryExpectedError,
      HttpApiError.Forbidden,
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/get-active-timer", {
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
