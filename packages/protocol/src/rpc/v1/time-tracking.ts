import { ProjectId, TimeRecordId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import {
  InvalidTimeEntryIntervalError,
  TimeEntryExpectedError,
  TimeRecordNotFoundError,
  TimerAlreadyRunningError,
} from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Timer = Schema.TaggedStruct("Timer", {
  id: TimeRecordId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1Timer" });

const TimeEntry = Schema.TaggedStruct("TimeEntry", {
  id: TimeRecordId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1TimeEntry" });

export class TimeTrackingRpcs extends RpcGroup.make(
  Rpc.make("v1/time-tracking/start-timer", {
    payload: Schema.Struct({
      id: Schema.optionalKey(TimeRecordId),
      projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
      startedAt: Schema.DateTimeUtc,
    }),
    success: Timer,
    error: Schema.Union([
      TimerAlreadyRunningError,
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/stop-timer", {
    payload: Schema.Struct({
      id: TimeRecordId,
      stoppedAt: Schema.DateTimeUtc,
    }),
    success: TimeEntry,
    error: Schema.Union([
      InvalidTimeEntryIntervalError,
      TimeRecordNotFoundError,
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/create-time-entry", {
    payload: Schema.Struct({
      id: Schema.optionalKey(TimeRecordId),
      projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
      startedAt: Schema.DateTimeUtc,
      stoppedAt: Schema.DateTimeUtc,
    }),
    success: TimeEntry,
    error: Schema.Union([
      InvalidTimeEntryIntervalError,
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/update-time-entry", {
    payload: Schema.Struct({
      id: TimeRecordId,
      patch: Schema.Struct({
        projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
        startedAt: Schema.optionalKey(Schema.DateTimeUtc),
        stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
      }),
    }),
    success: TimeEntry,
    error: Schema.Union([
      InvalidTimeEntryIntervalError,
      TimeRecordNotFoundError,
      TimeEntryExpectedError,
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  }),
  Rpc.make("v1/time-tracking/delete-time-entry", {
    payload: Schema.Struct({ id: TimeRecordId }),
    success: TimeEntry,
    error: Schema.Union([
      TimeRecordNotFoundError,
      TimeEntryExpectedError,
      HttpApiError.BadRequest,
      HttpApiError.Forbidden,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
