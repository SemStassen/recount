import type { TimeEntryId } from "@recount/kernel";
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
      return yield* new InvalidTimeEntryIntervalError();
    }

    return CompletedTimeEntry.make(timeEntry, { disableChecks: true });
  });

export const CompletedTimeEntryPatch = Schema.Struct({
  projectId: Schema.optionalKey(CompletedTimeEntry.fields.projectId),
  activityId: Schema.optionalKey(CompletedTimeEntry.fields.activityId),
  startedAt: Schema.optionalKey(CompletedTimeEntry.fields.startedAt),
  stoppedAt: Schema.optionalKey(CompletedTimeEntry.fields.stoppedAt),
});

export type CompletedTimeEntryPatch = typeof CompletedTimeEntryPatch.Type;

export function updateCompletedTimeEntry(
  timeEntry: CompletedTimeEntry,
  patch: CompletedTimeEntryPatch
): Effect.Effect<CompletedTimeEntry, InvalidTimeEntryIntervalError> {
  return createCompletedTimeEntry({ ...timeEntry, ...patch });
}

/** Splits at `at`, strictly inside the interval; the second part takes `secondId` and the same fields. */
export function splitCompletedTimeEntry(
  timeEntry: CompletedTimeEntry,
  at: DateTime.Utc,
  secondId: TimeEntryId
): Effect.Effect<
  readonly [CompletedTimeEntry, CompletedTimeEntry],
  InvalidTimeEntryIntervalError
> {
  if (
    !DateTime.isGreaterThan(at, timeEntry.startedAt) ||
    !DateTime.isLessThan(at, timeEntry.stoppedAt)
  ) {
    return Effect.fail(new InvalidTimeEntryIntervalError());
  }

  return Effect.succeed([
    CompletedTimeEntry.make({ ...timeEntry, stoppedAt: at }),
    CompletedTimeEntry.make({ ...timeEntry, id: secondId, startedAt: at }),
  ]);
}

/**
 * Covers both intervals, including any gap between them. The earlier entry survives and keeps
 * its Project and Activity, taking the later entry's where it has none.
 */
export function mergeCompletedTimeEntries(
  first: CompletedTimeEntry,
  second: CompletedTimeEntry
): CompletedTimeEntry {
  const [earlier, later] = DateTime.isLessThanOrEqualTo(
    first.startedAt,
    second.startedAt
  )
    ? [first, second]
    : [second, first];

  return CompletedTimeEntry.make({
    ...earlier,
    projectId: earlier.projectId ?? later.projectId,
    activityId: earlier.activityId ?? later.activityId,
    stoppedAt: DateTime.max(earlier.stoppedAt, later.stoppedAt),
  });
}
