import { generateUuid, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";

import { TimeEntry } from "#time-entry";

export type TimeEntryFixtureInput = Pick<TimeEntry, "startedAt" | "stoppedAt"> &
  Partial<TimeEntry>;

/** A Time Entry with no assignment and empty notes, unless a test or seed sets them. */
export const makeTimeEntryFixture = (timeEntry: TimeEntryFixtureInput) =>
  TimeEntry.make({
    id: TimeEntryId.make(generateUuid()),
    workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
    projectId: null,
    activityId: null,
    notes: "",
    ...timeEntry,
  });
