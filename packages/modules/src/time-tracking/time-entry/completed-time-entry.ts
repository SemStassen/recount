import { DateTime, Effect, Schema } from "effect";

import { InvalidTimeEntryIntervalError } from "../time-tracking-errors.ts";
import { TimeEntryFields } from "./shared.ts";

const hasValidInterval = (
  timeEntry: Pick<CompletedTimeEntry, "startedAt" | "stoppedAt">
) => DateTime.isGreaterThanOrEqualTo(timeEntry.stoppedAt, timeEntry.startedAt);

export const CompletedTimeEntry = Schema.Struct({
  _tag: Schema.tag("CompletedTimeEntry"),
  ...TimeEntryFields.fields,
  stoppedAt: Schema.DateTimeUtc,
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

export type CompletedTimeEntry = typeof CompletedTimeEntry.Type;

export const createCompletedTimeEntry = (
  timeEntry: Parameters<typeof CompletedTimeEntry.make>[0]
): Effect.Effect<CompletedTimeEntry, InvalidTimeEntryIntervalError> =>
  Effect.gen(function* () {
    if (!hasValidInterval(timeEntry)) {
      return yield* Effect.fail(new InvalidTimeEntryIntervalError());
    }

    return CompletedTimeEntry.make(timeEntry, { disableChecks: true });
  });

export const CompletedTimeEntryPatch = Schema.Struct({
  projectId: Schema.optionalKey(CompletedTimeEntry.fields.projectId),
  startedAt: Schema.optionalKey(CompletedTimeEntry.fields.startedAt),
  stoppedAt: Schema.optionalKey(CompletedTimeEntry.fields.stoppedAt),
});

export type CompletedTimeEntryPatch = typeof CompletedTimeEntryPatch.Type;

export function updateCompletedTimeEntry(
  timeEntry: CompletedTimeEntry,
  patch: CompletedTimeEntryPatch
): Effect.Effect<CompletedTimeEntry, InvalidTimeEntryIntervalError> {
  return createCompletedTimeEntry({
    id: timeEntry.id,
    workspaceMemberId: timeEntry.workspaceMemberId,
    projectId:
      patch.projectId === undefined ? timeEntry.projectId : patch.projectId,
    startedAt: patch.startedAt ?? timeEntry.startedAt,
    stoppedAt: patch.stoppedAt ?? timeEntry.stoppedAt,
  });
}
