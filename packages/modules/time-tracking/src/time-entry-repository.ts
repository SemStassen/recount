import type { RepositoryError } from "@recount/kernel";
import { ProjectId, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";
import * as S from "effect/Schema";

import { CompletedTimeEntry } from "./time-entry/completed-time-entry.ts";
import type { TimeEntry } from "./time-entry/time-entry.ts";
import { isTimer } from "./time-entry/time-entry.ts";
import { Timer } from "./time-entry/timer.ts";
import type { TimeEntryNotFoundError } from "./time-tracking-errors.ts";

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

interface TimeEntryRepositoryShape {
  readonly insert: (
    row: TimeEntryRow
  ) => Effect.Effect<TimeEntryRow, RepositoryError.Unexpected>;
  readonly update: (
    row: TimeEntryRow
  ) => Effect.Effect<
    TimeEntryRow,
    TimeEntryNotFoundError | RepositoryError.Unexpected
  >;
  readonly delete: (
    timeEntry: TimeEntryRow
  ) => Effect.Effect<void, TimeEntryNotFoundError | RepositoryError.Unexpected>;
  readonly findTimer: (
    workspaceMemberId: WorkspaceMemberId
  ) => Effect.Effect<Option.Option<TimeEntryRow>, RepositoryError.Unexpected>;
  readonly findById: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<Option.Option<TimeEntryRow>, RepositoryError.Unexpected>;
}

export class TimeEntryRepository extends Context.Service<
  TimeEntryRepository,
  TimeEntryRepositoryShape
>()("@recount/time-tracking/TimeEntryRepository") {}
