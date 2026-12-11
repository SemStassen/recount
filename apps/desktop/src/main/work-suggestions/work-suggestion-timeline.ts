import { ReviewedWorkSuggestion } from "@recount/app-ui/host";
import type {
  WorkSuggestionDay,
  WorkSuggestionDayRange,
  WorkSuggestionDecision,
  WorkSuggestionRequest,
} from "@recount/app-ui/host";
import * as TimeRange from "@recount/kernel/time-range";
import { DateTime, Duration, Equal, Order, Schema, Struct } from "effect";

import type { WorkSuggestionResult } from "./ports.ts";
import { preparationLimits } from "./work-suggestion-preparation.ts";

const minimumSuggestionDuration = Duration.minutes(10);

const rangesByStart = Order.mapInput(
  DateTime.Order,
  ({ start }: TimeRange.TimeRange) => start
);

const byStart = Order.mapInput(
  rangesByStart,
  ({ interval }: { readonly interval: TimeRange.TimeRange }) => interval
);

/** The parts of `ranges` outside `removed`, plus `added`. Parts that touch are merged. */
function withCovered(
  ranges: ReadonlyArray<TimeRange.TimeRange>,
  removed: TimeRange.TimeRange,
  added: TimeRange.TimeRange
): Array<TimeRange.TimeRange> {
  const kept = ranges.flatMap((range) => TimeRange.subtract(range, [removed]));
  const merged: Array<TimeRange.TimeRange> = [];

  for (const range of [
    ...kept,
    ...(DateTime.isGreaterThan(added.end, added.start) ? [added] : []),
  ].toSorted(rangesByStart)) {
    const last = merged.at(-1);

    if (
      last !== undefined &&
      DateTime.isLessThanOrEqualTo(range.start, last.end)
    ) {
      merged[merged.length - 1] = {
        start: last.start,
        end: DateTime.max(last.end, range.end),
      };
    } else {
      merged.push(range);
    }
  }

  return merged;
}

function partsOutside<
  S extends { readonly id: string; readonly interval: TimeRange.TimeRange },
>(suggestion: S, settled: ReadonlyArray<TimeRange.TimeRange>): Array<S> {
  const pieces = TimeRange.subtract(suggestion.interval, settled);
  const [onlyPiece] = pieces;

  if (pieces.length === 1 && Equal.equals(onlyPiece, suggestion.interval)) {
    return [suggestion];
  }

  return pieces.map((piece) => ({
    ...suggestion,
    interval: piece,
    id: `${suggestion.id}@${piece.start.epochMilliseconds}`,
  }));
}

/**
 * The suggestions of one Workspace on this device, by instant and in no time zone. Thus each day
 * that the calendar shows is a range over it. `covered` is the time that runs finished.
 */
export const WorkSuggestionTimeline = Schema.Struct({
  covered: Schema.Array(TimeRange.Schema),
  suggestions: Schema.Array(ReviewedWorkSuggestion),
});

export type WorkSuggestionTimeline = typeof WorkSuggestionTimeline.Type;

export const emptyWorkSuggestionTimeline: WorkSuggestionTimeline = {
  covered: [],
  suggestions: [],
};

/** The point up to which runs finished in `range`. Null when no run covered a part of it. */
function coveredThrough(
  timeline: WorkSuggestionTimeline,
  range: TimeRange.TimeRange
) {
  const last = timeline.covered.findLast((covered) =>
    TimeRange.overlaps(covered, range)
  );

  return last === undefined ? null : DateTime.min(last.end, range.end);
}

/** Where covered time ends before `instant`. A covered range that spans it ends at `instant`. */
export function coveredBefore(
  timeline: WorkSuggestionTimeline,
  instant: DateTime.Utc
) {
  const last = timeline.covered.findLast((covered) =>
    DateTime.isLessThan(covered.start, instant)
  );

  return last === undefined ? null : DateTime.min(last.end, instant);
}

export function dayView(
  timeline: WorkSuggestionTimeline,
  dayRange: WorkSuggestionDayRange
): WorkSuggestionDay {
  return {
    ...dayRange,
    through: coveredThrough(timeline, dayRange.range),
    suggestions: timeline.suggestions.filter((suggestion) =>
      TimeRange.overlaps(suggestion.interval, dayRange.range)
    ),
  };
}

export function generationStart(
  timeline: WorkSuggestionTimeline,
  day: TimeRange.TimeRange,
  scope: WorkSuggestionRequest["scope"]
) {
  return (
    (scope === "remaining" ? coveredThrough(timeline, day) : null) ?? day.start
  );
}

/**
 * Only finished work becomes final. Before `range.end`, two things wait for the next run: the
 * suggestion still in progress, and the last minimum block length. New suggestions keep only the
 * time that no decision covers, so a decision survives regeneration.
 */
export function withGeneratedSuggestions(
  timeline: WorkSuggestionTimeline,
  generated: WorkSuggestionResult,
  range: TimeRange.TimeRange
): WorkSuggestionTimeline {
  let finished = generated.suggestions;
  let through = generated.end;
  const last = finished.at(-1);

  if (DateTime.isLessThan(generated.end, range.end)) {
    // Work shorter than a block is not a candidate yet. Thus the next run reads its start again.
    through = DateTime.max(
      range.start,
      DateTime.subtractDuration(
        generated.end,
        Duration.millis(preparationLimits.minimum)
      )
    );

    if (
      last !== undefined &&
      Duration.isLessThan(
        DateTime.distance(last.interval.end, generated.end),
        Duration.millis(preparationLimits.gap)
      )
    ) {
      finished = finished.slice(0, -1);
      through = last.interval.start;
    }
  }

  const decided = timeline.suggestions.filter(
    (suggestion) => suggestion.status.kind !== "pending"
  );

  const kept = timeline.suggestions
    .filter((suggestion) => suggestion.status.kind === "pending")
    .flatMap((suggestion) => partsOutside(suggestion, [range]));

  const pending = finished
    .map((suggestion) => Struct.omit(suggestion, ["evidence"]))
    .flatMap((suggestion) =>
      partsOutside(
        suggestion,
        decided.map(({ interval }) => interval)
      )
    )
    .filter(({ interval }) =>
      Duration.isGreaterThanOrEqualTo(
        DateTime.distance(interval.start, interval.end),
        minimumSuggestionDuration
      )
    )
    .map((suggestion): ReviewedWorkSuggestion => ({
      ...suggestion,
      status: { kind: "pending" },
    }));

  return {
    covered: withCovered(timeline.covered, range, {
      start: range.start,
      end: through,
    }),
    suggestions: [...decided, ...kept, ...pending].toSorted(byStart),
  };
}

/**
 * Decides a pending suggestion. If the step names a suggestion that is gone or already decided,
 * nothing changes.
 */
export function applyDecision(
  timeline: WorkSuggestionTimeline,
  { kind, suggestionId }: WorkSuggestionDecision
): WorkSuggestionTimeline {
  const suggestion = timeline.suggestions.find(
    ({ id, status }) => id === suggestionId && status.kind === "pending"
  );

  if (suggestion === undefined) {
    return timeline;
  }

  return {
    ...timeline,
    suggestions: timeline.suggestions.map((current) =>
      current === suggestion ? { ...current, status: { kind } } : current
    ),
  };
}
