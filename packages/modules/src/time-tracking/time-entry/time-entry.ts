import * as S from "effect/Schema";

import { CompletedTimeEntry } from "./completed-time-entry.ts";
import { Timer } from "./timer.ts";

export type TimeEntry = typeof TimeEntry.Type;
export const TimeEntry = S.Union([Timer, CompletedTimeEntry]).pipe(
  S.toTaggedUnion("_tag")
);

export function isTimer(timeEntry: TimeEntry): timeEntry is Timer {
  return timeEntry._tag === "Timer";
}

export function isCompletedTimeEntry(
  timeEntry: TimeEntry
): timeEntry is CompletedTimeEntry {
  return timeEntry._tag === "CompletedTimeEntry";
}
