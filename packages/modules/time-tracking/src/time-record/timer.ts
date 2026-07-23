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
import { TimeEntry } from "./time-entry";
import type { Scope } from "./time-record";

export type Start = typeof Start.Type;
export const Start = S.Struct({
  id: GeneratedTimeRecordId,
  projectId: S.optionalKey(S.NullOr(ProjectId)),
  startedAt: S.DateTimeUtc.pipe(S.withConstructorDefault(DateTime.now)),
});

export type Type = typeof Schema.Type;
export const Schema = S.TaggedStruct("Timer", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: S.NullOr(ProjectId),
  startedAt: S.DateTimeUtc,
});

export function start(scope: Scope, data: Start): Type {
  return Schema.make({
    id: data.id,
    workspaceId: scope.workspaceId,
    workspaceMemberId: scope.workspaceMemberId,
    projectId: data.projectId ?? null,
    startedAt: data.startedAt,
  });
}

export function stop(
  timer: Type,
  stoppedAt: TimeEntry.Type["stoppedAt"]
): Effect.Effect<TimeEntry.Type, S.SchemaError> {
  return TimeEntry.create(
    {
      workspaceId: timer.workspaceId,
      workspaceMemberId: timer.workspaceMemberId,
    },
    {
      id: timer.id,
      projectId: timer.projectId,
      startedAt: timer.startedAt,
      stoppedAt,
    }
  );
}

/* oxlint-disable import/no-self-import oxc/no-barrel-file */
export * as Timer from "./timer";
