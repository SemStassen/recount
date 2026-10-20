import {
  ActivityId,
  CommandId,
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

/** Sent again when retrying a write, so the retry returns the original result. */
const commandId = Schema.optionalKey(CommandId);

const TimeEntryChange = Schema.Union([
  Schema.TaggedStruct("TimerStarted", {
    projectId: Schema.NullOr(ProjectId),
    activityId: Schema.NullOr(ActivityId),
    startedAt: Schema.DateTimeUtc,
  }),
  Schema.TaggedStruct("TimerStopped", { stoppedAt: Schema.DateTimeUtc }),
  Schema.TaggedStruct("TimeEntryRecorded", {
    projectId: Schema.NullOr(ProjectId),
    activityId: Schema.NullOr(ActivityId),
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }),
  Schema.TaggedStruct("TimeEntryProjectChanged", {
    projectId: Schema.NullOr(ProjectId),
  }),
  Schema.TaggedStruct("TimeEntryActivityChanged", {
    activityId: Schema.NullOr(ActivityId),
  }),
  Schema.TaggedStruct("TimeEntryRescheduled", {
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }),
  Schema.TaggedStruct("TimeEntryDeleted", {}),
]).annotate({ identifier: "RpcV1TimeEntryChange" });

export const TimeEntryHistoryEntry = Schema.Struct({
  version: Schema.Int,
  recordedAt: Schema.DateTimeUtc,
  /** Who made the change; null when it predates the event history. */
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
  change: TimeEntryChange,
}).annotate({ identifier: "RpcV1TimeEntryHistoryEntry" });

export type TimeEntryHistoryEntry = typeof TimeEntryHistoryEntry.Type;

export class TimeTrackingRpcs extends RpcGroup.make(
  Rpc.make("v1/time-tracking/start-timer", {
    payload: Schema.Struct({
      commandId,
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
      commandId,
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
      commandId,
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
      commandId,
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
    payload: Schema.Struct({ commandId, id: TimeEntryId }),
    success: Schema.Void,
    error: Schema.Union([
      TimeEntryNotFoundError,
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
  Rpc.make("v1/time-tracking/get-time-entry-history", {
    payload: Schema.Struct({ id: TimeEntryId }),
    success: Schema.Array(TimeEntryHistoryEntry),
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
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
