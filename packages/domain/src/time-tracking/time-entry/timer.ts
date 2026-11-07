import type { Effect } from "effect";
import { Struct, Schema } from "effect";

import type { InvalidTimeEntryIntervalError } from "../time-tracking-errors.ts";
import type { CompletedTimeEntry } from "./completed-time-entry.ts";
import { makeCompletedTimeEntry } from "./completed-time-entry.ts";
import { TimeEntryFields } from "./shared.ts";

export const Timer = Schema.Struct({
  _tag: Schema.tag("Timer"),
  ...Struct.omit(TimeEntryFields.fields, ["stoppedAt"]),
});

export type Timer = typeof Timer.Type;

export function stopTimer(
  timer: Timer,
  stoppedAt: CompletedTimeEntry["stoppedAt"]
): Effect.Effect<CompletedTimeEntry, InvalidTimeEntryIntervalError> {
  return makeCompletedTimeEntry({
    id: timer.id,
    workspaceMemberId: timer.workspaceMemberId,
    projectId: timer.projectId,
    activityId: timer.activityId,
    startedAt: timer.startedAt,
    stoppedAt,
    notes: timer.notes,
  });
}
