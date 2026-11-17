import { TimeEntry } from "@recount/domain/time-entry";
import { Schema, Struct } from "effect";

export const TimeEntryRow = Schema.Struct({
  ...TimeEntry.fields,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

export const ProjectTimeEntryRow = Schema.Struct(
  Struct.pick(TimeEntryRow.fields, [
    "workspaceMemberId",
    "projectId",
    "startedAt",
    "stoppedAt",
  ])
);
