import {
  ReviewedWorkSuggestion,
  WorkSuggestionReview,
} from "@recount/app-ui/host";
import type {
  WorkSuggestionDay,
  WorkSuggestionDayKey,
} from "@recount/app-ui/host";
import { Schema, Struct } from "effect";

import type { WorkSuggestionResult } from "./ports.ts";
import {
  byStart,
  Interval,
  outside,
  overlaps,
  withCovered,
} from "./suggestion-intervals.ts";
import { preparationLimits } from "./work-suggestion-preparation.ts";

/** Shorter suggestions are omitted; their time stays unassigned. */
const MINIMUM_SUGGESTION_DURATION = 10 * 60_000;

/** Runs that may leave a failed block for later before it is kept unclassified. */
const FAILED_BLOCK_RETRIES = 2;

const instant = Schema.Finite;

/**
 * One Workspace's suggestions on this device, by instant and in no time zone, so any day the
 * calendar shows is a range over it. `covered` is the time runs have finished; `retry` holds a
 * failed block at the end of `covered` for a few runs.
 */
export const WorkSuggestionTimeline = Schema.Struct({
  covered: Schema.Array(Interval),
  retry: Schema.NullOr(Schema.Struct({ at: instant, count: Schema.Finite })),
  unclassified: Schema.Array(
    Schema.Struct({ ...Interval.fields, blocks: Schema.Finite })
  ),
  suggestions: Schema.Array(ReviewedWorkSuggestion),
  reviewLog: Schema.Array(
    Schema.Struct({ at: instant, day: Interval, review: WorkSuggestionReview })
  ),
});

export type WorkSuggestionTimeline = typeof WorkSuggestionTimeline.Type;

export const emptyWorkSuggestionTimeline: WorkSuggestionTimeline = {
  covered: [],
  retry: null,
  unclassified: [],
  suggestions: [],
  reviewLog: [],
};

/** How far runs have finished within `range`; null when none covered any of it. */
function coveredThrough(timeline: WorkSuggestionTimeline, range: Interval) {
  const last = timeline.covered.findLast((interval) =>
    overlaps(interval, range)
  );

  return last === undefined ? null : Math.min(last.end, range.end);
}

/** The suggestions overlapping `key`, and how far runs have finished within it. */
export function dayView(
  timeline: WorkSuggestionTimeline,
  key: WorkSuggestionDayKey
): WorkSuggestionDay {
  const through = coveredThrough(timeline, key);

  return {
    ...key,
    generation:
      through === null
        ? null
        : {
            through,
            unclassifiedBlocks: timeline.unclassified
              .filter((entry) => overlaps(entry, key))
              .reduce((total, { blocks }) => total + blocks, 0),
          },
    suggestions: timeline.suggestions.filter((suggestion) =>
      overlaps(suggestion, key)
    ),
  };
}

/** Where a run over `day` starts: the whole day, or after its final suggestions. */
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
 * Adds a run over `range`, started at `range.start`, to the timeline. Only finished work becomes
 * final: before `range.end`, a suggestion still in progress at the run's end waits for the next
 * run, and so does a block the classifier failed on, for a few runs. Decided time is settled:
 * new suggestions keep only the time no accepted or dismissed suggestion covers, so a decision
 * survives regeneration. The run replaces the parts of pending suggestions within `range`.
 */
export function withGeneratedSuggestions(
  timeline: WorkSuggestionTimeline,
  generated: WorkSuggestionResult,
  range: Interval
): WorkSuggestionTimeline {
  let finished = generated.suggestions;
  let through = generated.end;

  let retry =
    timeline.retry !== null &&
    (timeline.retry.at < range.start || timeline.retry.at >= range.end)
      ? timeline.retry
      : null;

  const last = finished.at(-1);

  if (
    generated.end < range.end &&
    last !== undefined &&
    generated.end - last.end < preparationLimits.gap
  ) {
    finished = finished.slice(0, -1);
    through = last.start;
  }

  const unclassified = finished.find(
    ({ unclassifiedBlocks }) => unclassifiedBlocks > 0
  );

  const previousRetries =
    unclassified !== undefined && timeline.retry?.at === unclassified.start
      ? timeline.retry.count
      : 0;

  if (unclassified !== undefined && previousRetries < FAILED_BLOCK_RETRIES) {
    through = unclassified.start;
    finished = finished.filter(({ start }) => start < unclassified.start);
    retry = { at: through, count: previousRetries + 1 };
  }

  const decided = timeline.suggestions.filter(
    (suggestion) => suggestion.status.kind !== "pending"
  );

  const kept = timeline.suggestions
    .filter((suggestion) => suggestion.status.kind === "pending")
    .flatMap((suggestion) => outside(suggestion, [range]));

  const pending = finished
    .map((suggestion) => Struct.omit(suggestion, ["unclassifiedBlocks"]))
    .flatMap((suggestion) => outside(suggestion, decided))
    .filter(({ start, end }) => end - start >= MINIMUM_SUGGESTION_DURATION)
    .map((suggestion): ReviewedWorkSuggestion => ({
      ...suggestion,
      status: { kind: "pending" },
    }));

  return {
    ...timeline,
    covered: withCovered(timeline.covered, range, {
      start: range.start,
      end: through,
    }),
    retry,
    unclassified: [
      ...timeline.unclassified.filter((entry) => !overlaps(entry, range)),
      ...finished.flatMap(({ start, end, unclassifiedBlocks }) =>
        unclassifiedBlocks > 0
          ? [{ start, end, blocks: unclassifiedBlocks }]
          : []
      ),
    ],
    suggestions: [...decided, ...kept, ...pending].toSorted(byStart),
  };
}
