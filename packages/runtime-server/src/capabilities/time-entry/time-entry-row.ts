import { TimeEntry } from "@recount/domain/time-entry";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

export const TimeEntryRow = Schema.Struct({
  ...TimeEntry.fields,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

export const ProjectTimeEntryRow = Schema.Struct({
  workspaceMemberId: TimeEntryRow.fields.workspaceMemberId,
  projectId: ProjectId,
  startedAt: TimeEntryRow.fields.startedAt,
  stoppedAt: TimeEntryRow.fields.stoppedAt,
});
