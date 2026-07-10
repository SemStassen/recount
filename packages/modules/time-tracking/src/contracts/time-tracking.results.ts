import type { CommandId, TrackedTimeId } from "@recount/core";

import type { TimeEntry } from "../domain/time-entry.entity";
import type { Timer } from "../domain/timer.entity";

type TimerEntity = typeof Timer.entity.Type;
type TimeEntryEntity = typeof TimeEntry.entity.Type;

export interface TimeTrackingChangeset {
  readonly timer: {
    readonly created: TimerEntity | null;
    readonly deleted: TrackedTimeId | null;
  };
  readonly timeEntries: {
    readonly created: ReadonlyArray<TimeEntryEntity>;
    readonly updated: ReadonlyArray<TimeEntryEntity>;
  };
}

export interface TimeTrackingCommandResult {
  readonly commandId: CommandId;
  readonly changeset: TimeTrackingChangeset;
}

export const emptyTimeTrackingChangeset = (): TimeTrackingChangeset => ({
  timer: {
    created: null,
    deleted: null,
  },
  timeEntries: {
    created: [],
    updated: [],
  },
});
