import { generateUuid, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";

import { TimeEntry } from "#time-entry";

export type TimeEntrySeedInput = Pick<TimeEntry, "startedAt" | "stoppedAt"> &
  Partial<TimeEntry>;

/** A Time Entry with no assignment and empty notes, unless a test or seed sets them. */
export const makeTimeEntrySeed = (timeEntry: TimeEntrySeedInput) =>
  TimeEntry.make({
    id: TimeEntryId.make(generateUuid()),
    workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
    projectId: null,
    activityId: null,
    notes: "",
    ...timeEntry,
  });
