import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

const TimeEntry = Schema.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
  notes: Schema.String,
}).annotate({ identifier: "RpcV1TimeEntry" });

const Range = Schema.Struct({
  start: Schema.DateTimeUtc,
  end: Schema.DateTimeUtc,
});

const ReportTime = Schema.Struct({
  /** Null when the actor may not see who logged the time. */
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
  isOwn: Schema.Boolean,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  entryDuration: Schema.DurationFromMillis,
  entryCount: Schema.Int,
}).annotate({ identifier: "RpcV1ReportTime" });

export class TimeEntryRpcs extends RpcGroup.make(
  /** Lists the Time Entries that overlap [start, end). */
  Rpc.make("v1/time-entry/list", {
    payload: Range,
    success: Schema.Array(TimeEntry),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  /** Everyone's time that starts in [start, end), with who logged it only for those who manage Time Entries. */
  Rpc.make("v1/time-entry/list-report-time", {
    payload: Range,
    success: Schema.Struct({
      hasTimeEntries: Schema.Boolean,
      time: Schema.Array(ReportTime),
    }),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  }),
  /** The Time Entries that start in [start, end) and that the actor may export. */
  Rpc.make("v1/time-entry/list-for-export", {
    payload: Range,
    success: Schema.Array(TimeEntry),
    error: Schema.Union([
      HttpApiError.BadRequest,
      HttpApiError.InternalServerError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}
