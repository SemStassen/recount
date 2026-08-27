import { ProjectId, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { DateTime, Effect } from "effect";
import * as S from "effect/Schema";

import { InvalidTimeEntryIntervalError } from "../time-tracking-errors.ts";

const hasValidInterval = (
  timeEntry: Pick<CompletedTimeEntry, "startedAt" | "stoppedAt">
) => DateTime.isGreaterThanOrEqualTo(timeEntry.stoppedAt, timeEntry.startedAt);

export type CompletedTimeEntry = typeof CompletedTimeEntry.Type;
export const CompletedTimeEntry = S.TaggedStruct("CompletedTimeEntry", {
  id: TimeEntryId,
  workspaceMemberId: WorkspaceMemberId,
  projectId: S.NullOr(ProjectId),
  startedAt: S.DateTimeUtc,
  stoppedAt: S.DateTimeUtc,
}).check(
  S.makeFilter((timeEntry) =>
    hasValidInterval(timeEntry)
      ? true
      : {
          path: ["stoppedAt"],
          issue: "stoppedAt must not be before startedAt",
        }
  )
);

export const makeCompletedTimeEntry = (
  timeEntry: Parameters<typeof CompletedTimeEntry.make>[0]
): Effect.Effect<CompletedTimeEntry, InvalidTimeEntryIntervalError> =>
  Effect.gen(function* () {
    if (!hasValidInterval(timeEntry)) {
      return yield* Effect.fail(new InvalidTimeEntryIntervalError());
    }

    return CompletedTimeEntry.make(timeEntry, { disableChecks: true });
  });

export type CompletedTimeEntryPatch = typeof CompletedTimeEntryPatch.Type;
export const CompletedTimeEntryPatch = S.Struct({
  projectId: S.optionalKey(CompletedTimeEntry.fields.projectId),
  startedAt: S.optionalKey(CompletedTimeEntry.fields.startedAt),
  stoppedAt: S.optionalKey(CompletedTimeEntry.fields.stoppedAt),
});

export function updateCompletedTimeEntry(
  timeEntry: CompletedTimeEntry,
  patch: CompletedTimeEntryPatch
): Effect.Effect<CompletedTimeEntry, InvalidTimeEntryIntervalError> {
  return makeCompletedTimeEntry({
    id: timeEntry.id,
    workspaceMemberId: timeEntry.workspaceMemberId,
    projectId:
      patch.projectId === undefined ? timeEntry.projectId : patch.projectId,
    startedAt: patch.startedAt ?? timeEntry.startedAt,
    stoppedAt: patch.stoppedAt ?? timeEntry.stoppedAt,
  });
}
