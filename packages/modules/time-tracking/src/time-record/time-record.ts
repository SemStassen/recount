import { WorkspaceId, WorkspaceMemberId } from "@recount/core";
import * as S from "effect/Schema";

import { TimeEntry } from "./time-entry";
import { Timer } from "./timer";

export type Scope = typeof Scope.Type;
export const Scope = S.Struct({
  workspaceId: WorkspaceId,
  workspaceMemberId: WorkspaceMemberId,
});

export const Schema = S.Union([Timer.Schema, TimeEntry.Schema]).pipe(
  S.toTaggedUnion("_tag")
);

export type Type = typeof Schema.Type;

export function isTimer(timeRecord: Type): timeRecord is Timer.Type {
  return timeRecord._tag === "Timer";
}

export function isTimeEntry(timeRecord: Type): timeRecord is TimeEntry.Type {
  return timeRecord._tag === "TimeEntry";
}

/* oxlint-disable import/no-self-import oxc/no-barrel-file */
export * as TimeRecord from "./time-record";
