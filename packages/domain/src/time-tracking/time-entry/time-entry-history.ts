import { ActivityId, ProjectId } from "@recount/kernel";
import { DateTime, Option, Schema } from "effect";

import type { TimeEntry } from "./time-entry.ts";
import { isTimer } from "./time-entry.ts";

export const TimeEntryHistoryKind = Schema.Literals([
  "created",
  "updated",
  "deleted",
]);

/**
 * What one write did to a Time Entry. Each `from`/`to` pair is set only when
 * that field changed; for a created entry only `to` is set, and for a deleted
 * one only `from`.
 */
export const TimeEntryHistoryChange = Schema.Struct({
  kind: TimeEntryHistoryKind,
  fromProjectId: Schema.NullOr(ProjectId),
  toProjectId: Schema.NullOr(ProjectId),
  fromActivityId: Schema.NullOr(ActivityId),
  toActivityId: Schema.NullOr(ActivityId),
  fromStartedAt: Schema.NullOr(Schema.DateTimeUtc),
  toStartedAt: Schema.NullOr(Schema.DateTimeUtc),
  fromStoppedAt: Schema.NullOr(Schema.DateTimeUtc),
  toStoppedAt: Schema.NullOr(Schema.DateTimeUtc),
});

export type TimeEntryHistoryChange = typeof TimeEntryHistoryChange.Type;

interface Snapshot {
  readonly projectId: ProjectId | null;
  readonly activityId: ActivityId | null;
  readonly startedAt: DateTime.Utc | null;
  readonly stoppedAt: DateTime.Utc | null;
}

const empty: Snapshot = {
  projectId: null,
  activityId: null,
  startedAt: null,
  stoppedAt: null,
};

const snapshot = (timeEntry: TimeEntry): Snapshot => ({
  projectId: timeEntry.projectId,
  activityId: timeEntry.activityId,
  startedAt: timeEntry.startedAt,
  stoppedAt: isTimer(timeEntry) ? null : timeEntry.stoppedAt,
});

const sameTime = (a: DateTime.Utc | null, b: DateTime.Utc | null) =>
  a === null || b === null ? a === b : DateTime.Equivalence(a, b);

const historyKind = (
  before: TimeEntry | null,
  after: TimeEntry | null
): TimeEntryHistoryChange["kind"] => {
  if (before === null) {
    return "created";
  }

  return after === null ? "deleted" : "updated";
};

/**
 * The history row for a write that turned `before` into `after`, where null
 * means the entry doesn't exist. None when the write changed nothing.
 */
export function timeEntryHistoryChange(
  before: TimeEntry | null,
  after: TimeEntry | null
): Option.Option<TimeEntryHistoryChange> {
  const from = before === null ? empty : snapshot(before);
  const to = after === null ? empty : snapshot(after);

  const hasProjectChanged = from.projectId !== to.projectId;
  const hasActivityChanged = from.activityId !== to.activityId;
  const hasStartedAtChanged = !sameTime(from.startedAt, to.startedAt);
  const hasStoppedAtChanged = !sameTime(from.stoppedAt, to.stoppedAt);

  if (
    before !== null &&
    after !== null &&
    !hasProjectChanged &&
    !hasActivityChanged &&
    !hasStartedAtChanged &&
    !hasStoppedAtChanged
  ) {
    return Option.none();
  }

  return Option.some(
    TimeEntryHistoryChange.make({
      kind: historyKind(before, after),
      fromProjectId: hasProjectChanged ? from.projectId : null,
      toProjectId: hasProjectChanged ? to.projectId : null,
      fromActivityId: hasActivityChanged ? from.activityId : null,
      toActivityId: hasActivityChanged ? to.activityId : null,
      fromStartedAt: hasStartedAtChanged ? from.startedAt : null,
      toStartedAt: hasStartedAtChanged ? to.startedAt : null,
      fromStoppedAt: hasStoppedAtChanged ? from.stoppedAt : null,
      toStoppedAt: hasStoppedAtChanged ? to.stoppedAt : null,
    })
  );
}
