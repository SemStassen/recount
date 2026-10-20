import { Command } from "@recount/event-sourcing";
import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";

import { ActivityNotFoundError } from "#activity";
import { ProjectNotFoundError } from "#project";

import {
  ActivityNotAssignableError,
  InvalidTimeEntryIntervalError,
} from "../time-tracking-errors.ts";
import { CompletedTimeEntry } from "./completed-time-entry.ts";

export class TimeEntryRecorded extends Schema.TaggedClass<TimeEntryRecorded>()(
  "TimeEntryRecorded",
  {
    timeEntryId: TimeEntryId,
    workspaceId: WorkspaceId,
    workspaceMemberId: WorkspaceMemberId,
    projectId: Schema.NullOr(ProjectId),
    activityId: Schema.NullOr(ActivityId),
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }
) {}

/** Records a completed Time Entry for the acting Member. */
export const RecordTimeEntry = Command.make("RecordTimeEntry", {
  input: Schema.Struct({
    id: CompletedTimeEntry.fields.id,
    projectId: CompletedTimeEntry.fields.projectId,
    activityId: CompletedTimeEntry.fields.activityId,
    startedAt: CompletedTimeEntry.fields.startedAt,
    stoppedAt: CompletedTimeEntry.fields.stoppedAt,
  }),
  events: [TimeEntryRecorded],
  rejects: [
    InvalidTimeEntryIntervalError,
    ProjectNotFoundError,
    ActivityNotFoundError,
    ActivityNotAssignableError,
  ],
});
