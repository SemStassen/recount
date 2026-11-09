import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Schema } from "effect";

export const TimeEntryFields = Schema.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.NullOr(Schema.DateTimeUtc),
  notes: Schema.String,
});

export type TimeEntryFields = typeof TimeEntryFields.Type;
