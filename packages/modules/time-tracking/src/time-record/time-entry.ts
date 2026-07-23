import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import type { Effect } from "effect";
import { DateTime } from "effect";
import * as S from "effect/Schema";

import { GeneratedTimeRecordId } from "./shared";
import type { Scope } from "./time-record";

export type Create = typeof Create.Type;
export const Create = S.Struct({
  id: GeneratedTimeRecordId,
  projectId: S.optionalKey(S.NullOr(ProjectId)),
  startedAt: S.DateTimeUtc,
  stoppedAt: S.DateTimeUtc,
});

export type Update = typeof Update.Type;
export const Update = S.Struct({
  projectId: S.optionalKey(S.NullOr(ProjectId)),
  startedAt: S.optionalKey(S.DateTimeUtc),
  stoppedAt: S.optionalKey(S.DateTimeUtc),
});

export type Type = typeof Schema.Type;
export const Schema = S.TaggedStruct("TimeEntry", {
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

export function create(
  scope: Scope,
  data: Create
): Effect.Effect<Type, S.SchemaError> {
  return Schema.makeEffect({
    id: data.id,
    workspaceId: scope.workspaceId,
    workspaceMemberId: scope.workspaceMemberId,
    projectId: data.projectId ?? null,
    startedAt: data.startedAt,
    stoppedAt: data.stoppedAt,
  });
}

export function update(
  timeEntry: Type,
  patch: Update
): Effect.Effect<Type, S.SchemaError> {
  let { projectId } = timeEntry;
  const { projectId: updatedProjectId } = patch;
  if (updatedProjectId !== undefined) {
    projectId = updatedProjectId;
  }

  return create(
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

/* oxlint-disable import/no-self-import oxc/no-barrel-file */
export * as TimeEntry from "./time-entry";
