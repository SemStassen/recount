import type { WorkspaceActorShape } from "@recount/kernel";

import type { CompletedTimeEntry } from "./time-entry/completed-time-entry.ts";
import type { TimeEntry } from "./time-entry/time-entry.ts";
import type { Timer } from "./time-entry/timer.ts";

export const TimeTrackingPolicy = {
  canStopTimer: (actor: WorkspaceActorShape, timer: Timer) =>
    actor.workspaceMemberId === timer.workspaceMemberId,
  canUpdateTimeEntry: (
    actor: WorkspaceActorShape,
    timeEntry: CompletedTimeEntry
  ) => actor.workspaceMemberId === timeEntry.workspaceMemberId,
  canDeleteTimeEntry: (actor: WorkspaceActorShape, timeEntry: TimeEntry) =>
    actor.workspaceMemberId === timeEntry.workspaceMemberId,
};
