import { generateUuid, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";

import { CompletedTimeEntry } from "#time-tracking";

/** A Completed Time Entry with an empty assignment and notes, for tests that set only what they assert on. */
export const makeCompletedTimeEntryFixture = (
  timeEntry: Pick<CompletedTimeEntry, "startedAt" | "stoppedAt"> &
    Partial<CompletedTimeEntry>
) =>
  CompletedTimeEntry.make({
    id: TimeEntryId.make(generateUuid()),
    workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
    projectId: null,
    activityId: null,
    notes: "",
    ...timeEntry,
  });
