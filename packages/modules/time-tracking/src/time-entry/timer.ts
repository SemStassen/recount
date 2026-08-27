import { ProjectId, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import type { Effect } from "effect";
import * as S from "effect/Schema";

import type { InvalidTimeEntryIntervalError } from "../time-tracking-errors.ts";
import type { CompletedTimeEntry } from "./completed-time-entry.ts";
import { makeCompletedTimeEntry } from "./completed-time-entry.ts";

export type Timer = typeof Timer.Type;
export const Timer = S.TaggedStruct("Timer", {
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: S.NullOr(ProjectId),
  startedAt: S.DateTimeUtc,
});

export function stopTimer(
  timer: Timer,
  stoppedAt: CompletedTimeEntry["stoppedAt"]
): Effect.Effect<CompletedTimeEntry, InvalidTimeEntryIntervalError> {
  return makeCompletedTimeEntry({
    id: timer.id,
    workspaceMemberId: timer.workspaceMemberId,
    projectId: timer.projectId,
    startedAt: timer.startedAt,
    stoppedAt,
  });
}
