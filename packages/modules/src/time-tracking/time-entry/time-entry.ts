import { Schema } from "effect";

import { CompletedTimeEntry } from "./completed-time-entry.ts";
import { Timer } from "./timer.ts";

export type TimeEntry = typeof TimeEntry.Type;

export const TimeEntry = Schema.Union([Timer, CompletedTimeEntry]).pipe(
  Schema.toTaggedUnion("_tag")
);

export function isTimer(timeEntry: TimeEntry): timeEntry is Timer {
  return TimeEntry.guards.Timer(timeEntry);
}

export function isCompletedTimeEntry(
  timeEntry: TimeEntry
): timeEntry is CompletedTimeEntry {
  return TimeEntry.guards.CompletedTimeEntry(timeEntry);
}
