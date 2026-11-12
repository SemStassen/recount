import { Schema, Struct } from "effect";

import { TimeEntry } from "./time-entry.ts";

export const TimeEntryRow = Schema.Struct({
  ...TimeEntry.fields,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

/** What an update may change: never the id or the owner. */
export const TimeEntryValues = Schema.Struct(
  Struct.omit(TimeEntryRow.fields, ["id", "workspaceMemberId"])
);
