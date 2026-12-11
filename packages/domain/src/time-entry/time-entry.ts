import {
  ActivityId,
  actorHasPermission,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import * as TimeRange from "@recount/kernel/time-range";
import { Schema } from "effect";

import type { Activity } from "#activity";
import type { Project } from "#project";

export const TimeEntry = Schema.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  interval: TimeRange.Schema,
  notes: Schema.Trim,
}).annotate({ identifier: "TimeEntry" });

export type TimeEntry = typeof TimeEntry.Type;

export const TimeEntryPatch = Schema.Struct({
  projectId: Schema.optionalKey(TimeEntry.fields.projectId),
  activityId: Schema.optionalKey(TimeEntry.fields.activityId),
  interval: Schema.optionalKey(TimeEntry.fields.interval),
  notes: Schema.optionalKey(TimeEntry.fields.notes),
});

export type TimeEntryPatch = typeof TimeEntryPatch.Type;

/** The Time Entries an actor may read and change. Repositories apply it to every read and write. */
export const TimeEntryScope = Schema.TaggedUnion({
  Workspace: {},
  WorkspaceMember: {
    workspaceMemberId: WorkspaceMemberId,
  },
});

export type TimeEntryScope = typeof TimeEntryScope.Type;

export function timeEntryScope(actor: WorkspaceActorShape): TimeEntryScope {
  return actorHasPermission(actor, "time-entry:write-all")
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
