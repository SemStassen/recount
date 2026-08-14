import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/unstable/rpc";

import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  ProjectNotFoundError,
  TimeEntryExpectedError,
  TimeRecordNotFoundError,
  TimerAlreadyRunningError,
} from "./errors.ts";
import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const Timer = Schema.TaggedStruct("Timer", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1Timer" });

const TimeEntry = Schema.TaggedStruct("TimeEntry", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
}).annotate({ identifier: "RpcV1TimeEntry" });

export class TimeTrackingRpcs extends RpcGroup.make(
  Rpc.make("v1/time-tracking/start-timer", {
    payload: Schema.Struct({
      id: TimeRecordId,
      projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
      startedAt: Schema.DateTimeUtc,
    }),
    success: Timer,
    error: Schema.Union([
      BadRequestError,
      ForbiddenError,
      InternalServerError,
      ProjectNotFoundError,
      TimerAlreadyRunningError,
    ]),
  }),
  Rpc.make("v1/time-tracking/stop-timer", {
    payload: Schema.Struct({
      timeRecordId: TimeRecordId,
      stoppedAt: Schema.DateTimeUtc,
    }),
    success: TimeEntry,
    error: Schema.Union([
      BadRequestError,
      ForbiddenError,
      InternalServerError,
      TimeRecordNotFoundError,
    ]),
  }),
  Rpc.make("v1/time-tracking/create-time-entry", {
    payload: Schema.Struct({
      id: TimeRecordId,
      projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
      startedAt: Schema.DateTimeUtc,
      stoppedAt: Schema.DateTimeUtc,
    }),
    success: TimeEntry,
    error: Schema.Union([
      BadRequestError,
      ForbiddenError,
      InternalServerError,
      ProjectNotFoundError,
    ]),
  }),
  Rpc.make("v1/time-tracking/update-time-entry", {
    payload: Schema.Struct({
      timeRecordId: TimeRecordId,
      patch: Schema.Struct({
        projectId: Schema.optionalKey(Schema.NullOr(ProjectId)),
        startedAt: Schema.optionalKey(Schema.DateTimeUtc),
        stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
      }),
    }),
    success: TimeEntry,
    error: Schema.Union([
      BadRequestError,
      ForbiddenError,
      InternalServerError,
      ProjectNotFoundError,
      TimeRecordNotFoundError,
      TimeEntryExpectedError,
    ]),
  }),
  Rpc.make("v1/time-tracking/delete-time-entry", {
    payload: Schema.Struct({ timeRecordId: TimeRecordId }),
    success: TimeEntry,
    error: Schema.Union([
      BadRequestError,
      ForbiddenError,
      InternalServerError,
      TimeRecordNotFoundError,
      TimeEntryExpectedError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
