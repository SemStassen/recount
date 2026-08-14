import { WorkspaceMemberId, WorkspaceScope } from "@recount/kernel";
import * as S from "effect/Schema";

import { TimeEntry } from "./time-entry.ts";
import { Timer } from "./timer.ts";

export type TimeRecordScope = typeof TimeRecordScope.Type;
export const TimeRecordScope = S.Struct({
  ...WorkspaceScope.fields,
  workspaceMemberId: WorkspaceMemberId,
});

export const TimeRecord = S.Union([Timer, TimeEntry]).pipe(
  S.toTaggedUnion("_tag")
);

export type TimeRecord = typeof TimeRecord.Type;

export function isTimer(timeRecord: TimeRecord): timeRecord is Timer {
  return timeRecord._tag === "Timer";
}

export function isTimeEntry(timeRecord: TimeRecord): timeRecord is TimeEntry {
  return timeRecord._tag === "TimeEntry";
}
