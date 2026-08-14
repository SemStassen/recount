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
import { createTimeEntry } from "./time-entry.ts";
import type { TimeEntry } from "./time-entry.ts";
import type { TimeRecordScope } from "./time-record.ts";

export type TimerStart = typeof TimerStart.Type;
export const TimerStart = S.Struct({
  id: GeneratedTimeRecordId,
  projectId: S.optionalKey(S.NullOr(ProjectId)),
  startedAt: S.DateTimeUtc.pipe(S.withConstructorDefault(DateTime.now)),
});

export type Timer = typeof Timer.Type;
export const Timer = S.TaggedStruct("Timer", {
  id: TimeRecordId,
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: S.NullOr(ProjectId),
  startedAt: S.DateTimeUtc,
});

export function startTimer(scope: TimeRecordScope, data: TimerStart): Timer {
  return Timer.make({
    id: data.id,
    workspaceId: scope.workspaceId,
    workspaceMemberId: scope.workspaceMemberId,
    projectId: data.projectId ?? null,
    startedAt: data.startedAt,
  });
}

export function stopTimer(
  timer: Timer,
  stoppedAt: TimeEntry["stoppedAt"]
): Effect.Effect<TimeEntry, S.SchemaError> {
  return createTimeEntry(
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
