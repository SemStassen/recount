import type { WorkSuggestionDay } from "#host/work-suggestions.ts";

import type { TimeEntryInterval } from "../time-entry-interval.ts";

interface Interval {
  readonly start: number;
  readonly end: number;
}

/** Sorted, non-overlapping intervals covering the same instants, clipped to `bounds`. */
function normalize(intervals: ReadonlyArray<Interval>, bounds: Interval) {
  const merged: Array<Interval> = [];

  const clipped = intervals
    .flatMap((interval) => {
      const start = Math.max(interval.start, bounds.start);
      const end = Math.min(interval.end, bounds.end);

      return end > start ? [{ start, end }] : [];
    })
    .toSorted((a, b) => a.start - b.start);

  for (const interval of clipped) {
    const last = merged.at(-1);

    if (last && interval.start <= last.end) {
      merged[merged.length - 1] = {
        start: last.start,
        end: Math.max(last.end, interval.end),
      };
    } else {
      merged.push(interval);
    }
  }

  return merged;
}

const total = (intervals: ReadonlyArray<Interval>) =>
  intervals.reduce((sum, { start, end }) => sum + end - start, 0);

/**
 * What is left of a day's review: confirmed time, the pending suggestions, and the part of
 * their time no Time Entry covers yet. A day generated through its end with nothing pending is
 * reviewed.
 */
export function summarizeReviewDay(
  day: WorkSuggestionDay,
  timeEntries: ReadonlyArray<TimeEntryInterval>
) {
  const confirmed = normalize(
    timeEntries.map(({ startedAt, stoppedAt }) => ({
      start: startedAt.epochMilliseconds,
      end: stoppedAt.epochMilliseconds,
    })),
    day
  );

  const pending = day.suggestions.filter(
    (suggestion) => suggestion.status.kind === "pending"
  );

  const pendingTime = normalize(pending, day);

  const overlap = pendingTime.flatMap((suggested) =>
    confirmed.flatMap((entry) => {
      const start = Math.max(suggested.start, entry.start);
      const end = Math.min(suggested.end, entry.end);

      return end > start ? [{ start, end }] : [];
    })
  );

  return {
    confirmedMillis: total(confirmed),
    pendingCount: pending.length,
    unconfirmedMillis: total(pendingTime) - total(overlap),
    isReviewed: day.through === day.end && pending.length === 0,
  };
}
