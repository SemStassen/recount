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

import { InvalidTimeEntryIntervalError } from "../time-tracking-errors.ts";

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

export const TimeEntryPatch = Schema.Struct({
  projectId: Schema.optionalKey(TimeEntry.fields.projectId),
  activityId: Schema.optionalKey(TimeEntry.fields.activityId),
  startedAt: Schema.optionalKey(TimeEntry.fields.startedAt),
  stoppedAt: Schema.optionalKey(TimeEntry.fields.stoppedAt),
  notes: Schema.optionalKey(TimeEntry.fields.notes),
});

export type TimeEntryPatch = typeof TimeEntryPatch.Type;

export function updateTimeEntry(
  timeEntry: TimeEntry,
  patch: TimeEntryPatch
): Effect.Effect<TimeEntry, InvalidTimeEntryIntervalError> {
  return makeTimeEntry({ ...timeEntry, ...patch });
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

function hasValidInterval(
  timeEntry: Pick<TimeEntry, "startedAt" | "stoppedAt">
): boolean {
  return DateTime.isGreaterThanOrEqualTo(
    timeEntry.stoppedAt,
    timeEntry.startedAt
  );
}
