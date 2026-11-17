import {
  ActivityId,
  hasPermission,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import type { Activity } from "#activity";
import type { Project } from "#project";

import { InvalidTimeEntryIntervalError } from "./time-entry-errors.ts";

export const TimeEntry = Schema.Struct({
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  startedAt: Schema.DateTimeUtc,
  stoppedAt: Schema.DateTimeUtc,
  notes: Schema.String,
}).check(
  Schema.makeFilter((timeEntry) =>
    hasValidInterval(timeEntry)
      ? true
      : {
          path: ["stoppedAt"],
          issue: "stoppedAt must not be before startedAt",
        }
  )
);

export type TimeEntry = typeof TimeEntry.Type;

export const makeTimeEntry = Effect.fnUntraced(function* (
  timeEntry: Parameters<typeof TimeEntry.make>[0]
): Effect.fn.Return<TimeEntry, InvalidTimeEntryIntervalError> {
  if (!hasValidInterval(timeEntry)) {
    return yield* new InvalidTimeEntryIntervalError();
  }

  return TimeEntry.make(timeEntry, { disableChecks: true });
});

export const ProjectTimeEntry = Schema.Struct({
  workspaceMemberId: TimeEntry.fields.workspaceMemberId,
  projectId: ProjectId,
  startedAt: TimeEntry.fields.startedAt,
  stoppedAt: TimeEntry.fields.stoppedAt,
});

export type ProjectTimeEntry = typeof ProjectTimeEntry.Type;

export const TimeEntryPatch = Schema.Struct({
  projectId: Schema.optionalKey(TimeEntry.fields.projectId),
  activityId: Schema.optionalKey(TimeEntry.fields.activityId),
  startedAt: Schema.optionalKey(TimeEntry.fields.startedAt),
  stoppedAt: Schema.optionalKey(TimeEntry.fields.stoppedAt),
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

function hasValidInterval(
  timeEntry: Pick<TimeEntry, "startedAt" | "stoppedAt">
): boolean {
  return DateTime.isGreaterThanOrEqualTo(
    timeEntry.stoppedAt,
    timeEntry.startedAt
  );
}
