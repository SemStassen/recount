import { ActivityId, ProjectId } from "@recount/kernel";
import { DateTime, Schema } from "effect";

import type { CompletedTimeEntry } from "./completed-time-entry.ts";

/** The entity type Time Entry changes are recorded under in the history. */
export const TIME_ENTRY_ENTITY_TYPE = "TimeEntry";

export const TimerStarted = Schema.TaggedStruct("TimerStarted", {
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  startedAt: Schema.DateTimeUtc,
});

export const TimerStopped = Schema.TaggedStruct("TimerStopped", {
  stoppedAt: Schema.DateTimeUtc,
});

export const TimeEntryRecorded = Schema.TaggedStruct("TimeEntryRecorded", {
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
});

export const TimeEntryProjectChanged = Schema.TaggedStruct(
  "TimeEntryProjectChanged",
  { projectId: Schema.NullOr(ProjectId) }
);

export const TimeEntryActivityChanged = Schema.TaggedStruct(
  "TimeEntryActivityChanged",
  { activityId: Schema.NullOr(ActivityId) }
);

export const TimeEntryRescheduled = Schema.TaggedStruct(
  "TimeEntryRescheduled",
  { startedAt: Schema.DateTimeUtc, stoppedAt: Schema.DateTimeUtc }
);

export const TimeEntryDeleted = Schema.TaggedStruct("TimeEntryDeleted", {});

/** One recorded change to a Time Entry. */
export const TimeEntryChange = Schema.Union([
  TimerStarted,
  TimerStopped,
  TimeEntryRecorded,
  TimeEntryProjectChanged,
  TimeEntryActivityChanged,
  TimeEntryRescheduled,
  TimeEntryDeleted,
]);

export type TimeEntryChange = typeof TimeEntryChange.Type;

/** The changes an edit made, one per field group that differs. */
export function timeEntryEdits(
  before: CompletedTimeEntry,
  after: CompletedTimeEntry
): ReadonlyArray<TimeEntryChange> {
  const changes: Array<TimeEntryChange> = [];

  if (after.projectId !== before.projectId) {
    changes.push(TimeEntryProjectChanged.make({ projectId: after.projectId }));
  }

  if (after.activityId !== before.activityId) {
    changes.push(
      TimeEntryActivityChanged.make({ activityId: after.activityId })
    );
  }

  if (
    !DateTime.Equivalence(after.startedAt, before.startedAt) ||
    !DateTime.Equivalence(after.stoppedAt, before.stoppedAt)
  ) {
    changes.push(
      TimeEntryRescheduled.make({
        startedAt: after.startedAt,
        stoppedAt: after.stoppedAt,
      })
    );
  }

  return changes;
}

/** How a change is stored in the history. */
export const TimeEntryChangeJson = Schema.toCodecJson(TimeEntryChange);
