import { hasPermission, WorkspaceMemberId } from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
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

/** The Time Entries an actor may read and change. Repositories apply it to every read and write. */
export const TimeEntryScope = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type TimeEntryScope = typeof TimeEntryScope.Type;

/** A Member manages their own Time Entries; a role with `manageTimeEntries` manages the Workspace's. */
export function timeEntryScope(actor: WorkspaceActorShape): TimeEntryScope {
  return hasPermission(actor.role, "manageTimeEntries")
    ? TimeEntryScope.cases.Workspace.make({})
    : TimeEntryScope.cases.WorkspaceMember.make({
        workspaceMemberId: actor.workspaceMemberId,
      });
}

export function isInTimeEntryScope(
  scope: TimeEntryScope,
  timeEntry: TimeEntry
): boolean {
  return TimeEntryScope.match(scope, {
    Workspace: () => true,
    WorkspaceMember: ({ workspaceMemberId }) =>
      timeEntry.workspaceMemberId === workspaceMemberId,
  });
}

/** An archived Project gets no new Time Entries. */
export function canAssignProject(project: Project): boolean {
  return project.archivedAt === null;
}

/** An archived Activity gets no new Time Entries. */
export function canAssignActivity(activity: Activity): boolean {
  return activity.archivedAt === null;
}
