import {
  ReviewedWorkSuggestion,
  subtractIntervals,
} from "@recount/app-ui/host";
import type {
  WorkSuggestionDay,
  WorkSuggestionDayRange,
  WorkSuggestionDecision,
} from "@recount/app-ui/host";
import { Duration, Schema, Struct } from "effect";

import type { WorkSuggestionResult } from "./ports.ts";
import { preparationLimits } from "./work-suggestion-preparation.ts";

const minimumSuggestionDuration = Duration.minutes(10);

const Interval = Schema.Struct({
  start: Schema.Finite,
  end: Schema.Finite,
});

type Interval = typeof Interval.Type;

const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;

const byStart = (a: Interval, b: Interval) => a.start - b.start;

/** The parts of `intervals` outside `removed`, plus `added`. Parts that touch are merged. */
function withCovered(
  intervals: ReadonlyArray<Interval>,
  removed: Interval,
  added: Interval
): Array<Interval> {
  const kept = intervals.flatMap((interval) =>
    subtractIntervals(interval, [removed])
  );

  const merged: Array<Interval> = [];

  for (const interval of [
    ...kept,
    ...(added.end > added.start ? [added] : []),
  ].toSorted(byStart)) {
    const last = merged.at(-1);

    if (last !== undefined && interval.start <= last.end) {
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

function partsOutside<S extends Interval & { readonly id: string }>(
  suggestion: S,
  settled: ReadonlyArray<Interval>
): Array<S> {
  const pieces = subtractIntervals(suggestion, settled);
  const [onlyPiece] = pieces;

  return pieces.length === 1 &&
    onlyPiece?.start === suggestion.start &&
    onlyPiece.end === suggestion.end
    ? [suggestion]
    : pieces.map((piece) => ({
        ...suggestion,
        ...piece,
        id: `${suggestion.id}@${piece.start}`,
      }));
}

/**
 * The suggestions of one Workspace on this device, by instant and in no time zone. Thus each day
 * that the calendar shows is a range over it. `covered` is the time that runs finished.
 */
export const WorkSuggestionTimeline = Schema.Struct({
  covered: Schema.Array(Interval),
  suggestions: Schema.Array(ReviewedWorkSuggestion),
});

export type WorkSuggestionTimeline = typeof WorkSuggestionTimeline.Type;

export const emptyWorkSuggestionTimeline: WorkSuggestionTimeline = {
  covered: [],
  suggestions: [],
};

/** The point up to which runs finished in `range`. Null when no run covered a part of it. */
function coveredThrough(timeline: WorkSuggestionTimeline, range: Interval) {
  const last = timeline.covered.findLast((interval) =>
    overlaps(interval, range)
  );

  return last === undefined ? null : Math.min(last.end, range.end);
}

export function dayView(
  timeline: WorkSuggestionTimeline,
  dayRange: WorkSuggestionDayRange
): WorkSuggestionDay {
  return {
    ...dayRange,
    through: coveredThrough(timeline, dayRange),
    suggestions: timeline.suggestions.filter((suggestion) =>
      overlaps(suggestion, dayRange)
    ),
  };
}

export function generationStart(
  timeline: WorkSuggestionTimeline,
  day: Interval,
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
  range: Interval
): WorkSuggestionTimeline {
  let finished = generated.suggestions;
  let through = generated.end;
  const last = finished.at(-1);

  if (generated.end < range.end) {
    // Work shorter than a block is not a candidate yet. Thus the next run reads its start again.
    through = Math.max(range.start, generated.end - preparationLimits.minimum);

    if (
      last !== undefined &&
      generated.end - last.end < preparationLimits.gap
    ) {
      finished = finished.slice(0, -1);
      through = last.start;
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
    .flatMap((suggestion) => partsOutside(suggestion, decided))
    .filter(
      ({ start, end }) =>
        end - start >= Duration.toMillis(minimumSuggestionDuration)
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

  return suggestion === undefined
    ? timeline
    : {
        ...timeline,
        suggestions: timeline.suggestions.map((current) =>
          current === suggestion ? { ...current, status: { kind } } : current
        ),
      };
}
