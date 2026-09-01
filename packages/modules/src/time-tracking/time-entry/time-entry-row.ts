import { ProjectId, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import * as S from "effect/Schema";

import { CompletedTimeEntry } from "./completed-time-entry.ts";
import type { TimeEntry } from "./time-entry.ts";
import { isTimer } from "./time-entry.ts";
import { Timer } from "./timer.ts";

export const TimeEntryRow = S.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: S.NullOr(ProjectId),
  startedAt: S.DateTimeUtcFromDate,
  stoppedAt: S.NullOr(S.DateTimeUtcFromDate),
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
