import { Schema } from "effect";

import { CompletedTimeEntry } from "./completed-time-entry.ts";
import { TimeEntryFields } from "./shared.ts";
import type { TimeEntry } from "./time-entry.ts";
import { isTimer } from "./time-entry.ts";
import { Timer } from "./timer.ts";

export const TimeEntryRow = Schema.Struct({
  ...TimeEntryFields.fields,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

export type TimeEntryRow = typeof TimeEntryRow.Type;

export function timeEntryFromRow(row: TimeEntryRow): TimeEntry {
  if (row.stoppedAt === null) {
    return Timer.make(row);
  }

  const { stoppedAt } = row;

  return CompletedTimeEntry.make({
    ...row,
    stoppedAt,
  });
}

export function timeEntryToRow(timeEntry: TimeEntry): TimeEntryRow {
  return TimeEntryRow.make({
    ...timeEntry,
    stoppedAt: isTimer(timeEntry) ? null : timeEntry.stoppedAt,
  });
}
