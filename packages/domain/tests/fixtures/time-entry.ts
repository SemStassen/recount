import { generateUuid, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";

import { TimeEntry } from "#time-tracking";

/** A Time Entry with an empty assignment and notes, for tests that set only what they assert on. */
export const makeTimeEntryFixture = (
  timeEntry: Pick<TimeEntry, "startedAt" | "stoppedAt"> & Partial<TimeEntry>
) =>
  TimeEntry.make({
    id: TimeEntryId.make(generateUuid()),
    workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
    projectId: null,
    activityId: null,
    notes: "",
    ...timeEntry,
  });
