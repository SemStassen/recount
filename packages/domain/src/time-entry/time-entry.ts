import {
  ActivityId,
  hasPermission,
  ProjectId,
  TimeEntryId,
  TimeRange,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { Schema } from "effect";

import type { Activity } from "#activity";
import type { Project } from "#project";

export const TimeEntry = Schema.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  interval: TimeRange,
  notes: Schema.Trim,
});

export type TimeEntry = typeof TimeEntry.Type;

export const TimeEntryPatch = Schema.Struct({
  projectId: Schema.optionalKey(TimeEntry.fields.projectId),
  activityId: Schema.optionalKey(TimeEntry.fields.activityId),
  interval: Schema.optionalKey(TimeEntry.fields.interval),
  notes: Schema.optionalKey(TimeEntry.fields.notes),
});

export type TimeEntryPatch = typeof TimeEntryPatch.Type;

/** The Time Entries an actor may read and change. Repositories apply it to every read and write. */
export const TimeEntryScope = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type TimeEntryScope = typeof TimeEntryScope.Type;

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

export function canAssignProject(project: Project): boolean {
  return project.archivedAt === null;
}

export function canAssignActivity(activity: Activity): boolean {
  return activity.archivedAt === null;
}
