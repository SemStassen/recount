import { Schema } from "effect";

import type { Activity } from "#activity";
import type { Project } from "#project";

import { CompletedTimeEntry } from "./completed-time-entry.ts";
import { Timer } from "./timer.ts";

export const TimeEntry = Schema.Union([Timer, CompletedTimeEntry]).pipe(
  Schema.toTaggedUnion("_tag")
);

export type TimeEntry = typeof TimeEntry.Type;

export function isTimer(timeEntry: TimeEntry): timeEntry is Timer {
  return TimeEntry.guards.Timer(timeEntry);
}

export function isCompletedTimeEntry(
  timeEntry: TimeEntry
): timeEntry is CompletedTimeEntry {
  return TimeEntry.guards.CompletedTimeEntry(timeEntry);
}

/** An archived Project gets no new Time Entries. */
export function canAssignProject(project: Project): boolean {
  return project.archivedAt === null;
}

/** An archived Activity gets no new Time Entries. */
export function canAssignActivity(activity: Activity): boolean {
  return activity.archivedAt === null;
}
