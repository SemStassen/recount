import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { Effect } from "effect";
import { DateTime } from "effect";
import * as S from "effect/Schema";

import { GeneratedTimeRecordId } from "./shared.ts";
import type { TimeRecordScope } from "./time-record.ts";

export type TimeEntryCreate = typeof TimeEntryCreate.Type;
export const TimeEntryCreate = S.Struct({
  id: GeneratedTimeRecordId,
  projectId: S.optionalKey(S.NullOr(ProjectId)),
  startedAt: S.DateTimeUtc,
  stoppedAt: S.DateTimeUtc,
});

export type TimeEntryUpdate = typeof TimeEntryUpdate.Type;
export const TimeEntryUpdate = S.Struct({
  projectId: S.optionalKey(S.NullOr(ProjectId)),
  startedAt: S.optionalKey(S.DateTimeUtc),
  stoppedAt: S.optionalKey(S.DateTimeUtc),
});

export type TimeEntry = typeof TimeEntry.Type;
export const TimeEntry = S.TaggedStruct("TimeEntry", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: S.NullOr(ProjectId),
  startedAt: S.DateTimeUtc,
  stoppedAt: S.DateTimeUtc,
}).check(
  S.makeFilter((entry) => {
    if (!DateTime.isGreaterThanOrEqualTo(entry.stoppedAt, entry.startedAt)) {
      return {
        path: ["stoppedAt"],
        issue: "stoppedAt must not be before startedAt",
      };
    }
    return true;
  })
);

export function createTimeEntry(
  scope: TimeRecordScope,
  data: TimeEntryCreate
): Effect.Effect<TimeEntry, S.SchemaError> {
  return TimeEntry.makeEffect({
    id: data.id,
    workspaceId: scope.workspaceId,
    workspaceMemberId: scope.workspaceMemberId,
    projectId: data.projectId ?? null,
    startedAt: data.startedAt,
    stoppedAt: data.stoppedAt,
  });
}

export function updateTimeEntry(
  timeEntry: TimeEntry,
  patch: TimeEntryUpdate
): Effect.Effect<TimeEntry, S.SchemaError> {
  let { projectId } = timeEntry;
  const { projectId: updatedProjectId } = patch;
  if (updatedProjectId !== undefined) {
    projectId = updatedProjectId;
  }

  return createTimeEntry(
    {
      workspaceId: timeEntry.workspaceId,
      workspaceMemberId: timeEntry.workspaceMemberId,
    },
    {
      id: timeEntry.id,
      projectId,
      startedAt: patch.startedAt ?? timeEntry.startedAt,
      stoppedAt: patch.stoppedAt ?? timeEntry.stoppedAt,
    }
  );
}
