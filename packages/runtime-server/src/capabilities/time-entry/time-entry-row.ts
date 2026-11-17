import { ProjectTimeEntry, TimeEntry } from "@recount/domain/time-entry";
import { Schema } from "effect";

export const TimeEntryRow = Schema.Struct({
  ...TimeEntry.fields,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

export const ProjectTimeEntryRow = Schema.Struct({
  ...ProjectTimeEntry.fields,
  startedAt: TimeEntryRow.fields.startedAt,
  stoppedAt: TimeEntryRow.fields.stoppedAt,
});
