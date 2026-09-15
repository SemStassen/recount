import { ProjectId, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

import { CompletedTimeEntry } from "./completed-time-entry.ts";
import type { TimeEntry } from "./time-entry.ts";
import { isTimer } from "./time-entry.ts";
import { Timer } from "./timer.ts";

export const TimeEntryRow = Schema.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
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
