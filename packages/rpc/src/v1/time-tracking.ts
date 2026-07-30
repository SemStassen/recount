import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";
import { Rpc } from "effect/unstable/rpc";

import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  ProjectNotFoundError,
  TimeEntryExpectedError,
  TimeRecordNotFoundError,
  TimerAlreadyRunningError,
  UnauthorizedError,
} from "./errors";

export type Timer = typeof Timer.Type;
export const Timer = Schema.TaggedStruct("Timer", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1Timer" });

export type TimeEntry = typeof TimeEntry.Type;
export const TimeEntry = Schema.TaggedStruct("TimeEntry", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1TimeEntry" });

export type StartTimerPayload = typeof StartTimerPayload.Type;
export const StartTimerPayload = Schema.Struct({
  timeRecordId: Schema.optionalKey(TimeRecordId),
  projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
  startedAt: Schema.optionalKey(Schema.DateTimeUtc),
});

export const StartTimer = Rpc.make("v1/time-records/start-timer", {
  payload: StartTimerPayload,
  success: Timer,
  error: Schema.Union([
    UnauthorizedError,
    ForbiddenError,
    BadRequestError,
    InternalServerError,
    ProjectNotFoundError,
    TimerAlreadyRunningError,
  ]),
});

export type StopTimerPayload = typeof StopTimerPayload.Type;
export const StopTimerPayload = Schema.Struct({
  timeRecordId: TimeRecordId,
  stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
});

export const StopTimer = Rpc.make("v1/time-records/stop-timer", {
  payload: StopTimerPayload,
  success: TimeEntry,
  error: Schema.Union([
    UnauthorizedError,
    ForbiddenError,
    BadRequestError,
    InternalServerError,
    TimeRecordNotFoundError,
  ]),
});

export type CreateTimeEntryPayload = typeof CreateTimeEntryPayload.Type;
export const CreateTimeEntryPayload = Schema.Struct({
  timeRecordId: Schema.optionalKey(TimeRecordId),
  projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
});

export const CreateTimeEntry = Rpc.make("v1/time-records/create-time-entry", {
  payload: CreateTimeEntryPayload,
  success: TimeEntry,
  error: Schema.Union([
    UnauthorizedError,
    ForbiddenError,
    BadRequestError,
    InternalServerError,
    ProjectNotFoundError,
  ]),
});

export type UpdateTimeEntryPayload = typeof UpdateTimeEntryPayload.Type;
export const UpdateTimeEntryPayload = Schema.Struct({
  timeRecordId: TimeRecordId,
  patch: Schema.Struct({
    projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
    startedAt: Schema.optionalKey(Schema.DateTimeUtc),
    stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
  }),
});

export const UpdateTimeEntry = Rpc.make("v1/time-records/update-time-entry", {
  payload: UpdateTimeEntryPayload,
  success: TimeEntry,
  error: Schema.Union([
    UnauthorizedError,
    ForbiddenError,
    BadRequestError,
    InternalServerError,
    ProjectNotFoundError,
    TimeRecordNotFoundError,
    TimeEntryExpectedError,
  ]),
});

export type DeleteTimeEntryPayload = typeof DeleteTimeEntryPayload.Type;
export const DeleteTimeEntryPayload = Schema.Struct({
  timeRecordId: TimeRecordId,
});

export const DeleteTimeEntry = Rpc.make("v1/time-records/delete-time-entry", {
  payload: DeleteTimeEntryPayload,
  success: TimeEntry,
  error: Schema.Union([
    UnauthorizedError,
    ForbiddenError,
    BadRequestError,
    InternalServerError,
    TimeRecordNotFoundError,
    TimeEntryExpectedError,
  ]),
});
