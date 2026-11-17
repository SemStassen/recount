import { ReviewedWorkSuggestion } from "@recount/app-ui/host";
import type {
  WorkSuggestionDay,
  WorkSuggestionDayRange,
  WorkSuggestionDecision,
} from "@recount/app-ui/host";
import type { Period } from "@recount/kernel";
import {
  isPeriodOverlapping,
  PeriodFromMillis,
  subtractPeriods,
} from "@recount/kernel";
import { DateTime, Duration, Equal, Order, Schema, Struct } from "effect";

import type { WorkSuggestionResult } from "./ports.ts";
import { preparationLimits } from "./work-suggestion-preparation.ts";

const minimumSuggestionDuration = Duration.minutes(10);

const periodsByStart = Order.mapInput(
  DateTime.Order,
  ({ start }: Period) => start
);

const byStart = Order.mapInput(
  periodsByStart,
  ({ period }: { readonly period: Period }) => period
);

/** The parts of `periods` outside `removed`, plus `added`. Parts that touch are merged. */
function withCovered(
  periods: ReadonlyArray<Period>,
  removed: Period,
  added: Period
): Array<Period> {
  const kept = periods.flatMap((period) => subtractPeriods(period, [removed]));
  const merged: Array<Period> = [];

  for (const period of [
    ...kept,
    ...(DateTime.isGreaterThan(added.end, added.start) ? [added] : []),
  ].toSorted(periodsByStart)) {
    const last = merged.at(-1);

    if (
      last !== undefined &&
      DateTime.isLessThanOrEqualTo(period.start, last.end)
    ) {
      merged[merged.length - 1] = {
        start: last.start,
        end: DateTime.max(last.end, period.end),
      };
    } else {
      merged.push(period);
    }
  }

  return merged;
}

function partsOutside<
  S extends { readonly id: string; readonly period: Period },
>(suggestion: S, settled: ReadonlyArray<Period>): Array<S> {
  const pieces = subtractPeriods(suggestion.period, settled);
  const [onlyPiece] = pieces;

  if (pieces.length === 1 && Equal.equals(onlyPiece, suggestion.period)) {
    return [suggestion];
  }

  return pieces.map((piece) => ({
    ...suggestion,
    period: piece,
    id: `${suggestion.id}@${piece.start.epochMilliseconds}`,
  }));
}

/**
 * The suggestions of one Workspace on this device, by instant and in no time zone. Thus each day
 * that the calendar shows is a range over it. `covered` is the time that runs finished.
 */
export const WorkSuggestionTimeline = Schema.Struct({
  covered: Schema.Array(PeriodFromMillis),
  suggestions: Schema.Array(ReviewedWorkSuggestion),
});

export type WorkSuggestionTimeline = typeof WorkSuggestionTimeline.Type;

export const emptyWorkSuggestionTimeline: WorkSuggestionTimeline = {
  covered: [],
  suggestions: [],
};

/** The point up to which runs finished in `range`. Null when no run covered a part of it. */
function coveredThrough(timeline: WorkSuggestionTimeline, range: Period) {
  const last = timeline.covered.findLast((covered) =>
    isPeriodOverlapping(covered, range)
  );

  return last === undefined ? null : DateTime.min(last.end, range.end);
}

export function dayView(
  timeline: WorkSuggestionTimeline,
  dayRange: WorkSuggestionDayRange
): WorkSuggestionDay {
  return {
    ...dayRange,
    through: coveredThrough(timeline, dayRange.period),
    suggestions: timeline.suggestions.filter((suggestion) =>
      isPeriodOverlapping(suggestion.period, dayRange.period)
    ),
  };
}

export function generationStart(
  timeline: WorkSuggestionTimeline,
  day: Period,
  scope: "remaining" | "day"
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
  range: Period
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
        DateTime.distance(last.period.end, generated.end),
        Duration.millis(preparationLimits.gap)
      )
    ) {
      finished = finished.slice(0, -1);
      through = last.period.start;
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
        decided.map(({ period }) => period)
      )
    )
    .filter(({ period }) =>
      Duration.isGreaterThanOrEqualTo(
        DateTime.distance(period.start, period.end),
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
