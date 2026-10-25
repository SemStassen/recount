import {
  ReviewedWorkSuggestion,
  WorkSuggestionReview,
} from "@recount/app-ui/host";
import type {
  WorkSuggestion,
  WorkSuggestionDay,
  WorkSuggestionDayKey,
  WorkSuggestionStatus,
} from "@recount/app-ui/host";
import { Match, Schema, Struct } from "effect";

import type { WorkSuggestionResult } from "./ports.ts";
import { preparationLimits } from "./work-suggestion-preparation.ts";

/** Shorter suggestions are omitted; their time stays unassigned. */
const MINIMUM_SUGGESTION_DURATION = 10 * 60_000;

/** Runs that may leave a failed block for later before it is kept unclassified. */
const FAILED_BLOCK_RETRIES = 2;

const instant = Schema.Finite;

export const Interval = Schema.Struct({ start: instant, end: instant });

export type Interval = typeof Interval.Type;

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

const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;

const byStart = (a: Interval, b: Interval) => a.start - b.start;

/** The parts of `intervals` outside `removed`, then `added`, merged where they touch. */
function withCovered(
  intervals: ReadonlyArray<Interval>,
  removed: Interval,
  added: Interval
): Array<Interval> {
  const kept = intervals.flatMap(({ start, end }) =>
    [
      { start, end: Math.min(end, removed.start) },
      { start: Math.max(start, removed.end), end },
    ].filter((piece) => piece.end > piece.start)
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
 * The part of `suggestion` within `piece`, keeping the evidence observed there. The first and
 * last pieces also keep evidence at the suggestion's own edges.
 */
function slice<S extends WorkSuggestion>(
  suggestion: S,
  piece: Interval,
  id: string
): S {
  return {
    ...suggestion,
    id,
    start: piece.start,
    end: piece.end,
    evidence: suggestion.evidence.filter(
      ({ timestamp }) =>
        (timestamp >= piece.start || piece.start === suggestion.start) &&
        (timestamp < piece.end || piece.end === suggestion.end)
    ),
  };
}

/** The parts of `suggestion` that no `settled` interval covers. */
function outside<S extends WorkSuggestion>(
  suggestion: S,
  settled: ReadonlyArray<Interval>
): Array<S> {
  let pieces: Array<Interval> = [suggestion];

  for (const covered of settled) {
    pieces = pieces.flatMap((piece) =>
      covered.end <= piece.start || covered.start >= piece.end
        ? [piece]
        : [
            { start: piece.start, end: covered.start },
            { start: covered.end, end: piece.end },
          ].filter(({ start, end }) => end > start)
    );
  }

  return pieces.length === 1 && pieces[0] === suggestion
    ? [suggestion]
    : pieces.map((piece) =>
        slice(suggestion, piece, `${suggestion.id}@${piece.start}`)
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

  const failed = finished.find(({ failedBlocks }) => failedBlocks > 0);

  const previousRetries =
    failed !== undefined && timeline.retry?.at === failed.start
      ? timeline.retry.count
      : 0;

  if (failed !== undefined && previousRetries < FAILED_BLOCK_RETRIES) {
    through = failed.start;
    finished = finished.filter(({ start }) => start < failed.start);
    retry = { at: through, count: previousRetries + 1 };
  }

  const decided = timeline.suggestions.filter(
    (suggestion) => suggestion.status.kind !== "pending"
  );

  const kept = timeline.suggestions
    .filter((suggestion) => suggestion.status.kind === "pending")
    .flatMap((suggestion) => outside(suggestion, [range]));

  const pending = finished
    .map((suggestion) => Struct.omit(suggestion, ["failedBlocks"]))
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
      ...finished.flatMap(({ start, end, failedBlocks }) =>
        failedBlocks > 0 ? [{ start, end, blocks: failedBlocks }] : []
      ),
    ],
    suggestions: [...decided, ...kept, ...pending].toSorted(byStart),
  };
}

function findPending(timeline: WorkSuggestionTimeline, id: string) {
  return timeline.suggestions.find(
    (suggestion) => suggestion.id === id && suggestion.status.kind === "pending"
  );
}

function replace(
  timeline: WorkSuggestionTimeline,
  removed: ReadonlyArray<ReviewedWorkSuggestion>,
  added: ReadonlyArray<ReviewedWorkSuggestion>
): WorkSuggestionTimeline["suggestions"] {
  return [
    ...timeline.suggestions.filter(
      (suggestion) => !removed.includes(suggestion)
    ),
    ...added,
  ].toSorted(byStart);
}

function decide(
  timeline: WorkSuggestionTimeline,
  id: string,
  status: WorkSuggestionStatus
): WorkSuggestionTimeline["suggestions"] | null {
  const suggestion = findPending(timeline, id);

  return suggestion
    ? replace(timeline, [suggestion], [{ ...suggestion, status }])
    : null;
}

function split(
  timeline: WorkSuggestionTimeline,
  day: Interval,
  id: string,
  at: number
) {
  const suggestion = findPending(timeline, id);

  // Each part stays where the day can show it, and stored with the day's files.
  if (
    !suggestion ||
    at <= Math.max(suggestion.start, day.start) ||
    at >= Math.min(suggestion.end, day.end)
  ) {
    return null;
  }

  return replace(
    timeline,
    [suggestion],
    [
      slice(suggestion, { start: suggestion.start, end: at }, suggestion.id),
      slice(
        suggestion,
        { start: at, end: suggestion.end },
        `${suggestion.id}@${at}`
      ),
    ]
  );
}

/** The earlier suggestion grows to cover both and keeps what it names, like merged Time Entries. */
function merge(timeline: WorkSuggestionTimeline, id: string, nextId: string) {
  const first = findPending(timeline, id);
  const second = findPending(timeline, nextId);

  if (!first || !second || first === second) {
    return null;
  }

  const [earlier, later] =
    byStart(first, second) <= 0 ? [first, second] : [second, first];

  const span = { start: earlier.start, end: Math.max(earlier.end, later.end) };

  // Merging over a decision would count the decided time twice.
  if (
    timeline.suggestions.some(
      (suggestion) =>
        suggestion.status.kind !== "pending" && overlaps(suggestion, span)
    )
  ) {
    return null;
  }

  return replace(
    timeline,
    [earlier, later],
    [
      {
        ...earlier,
        end: span.end,
        projectId: earlier.projectId ?? later.projectId,
        activityId: earlier.activityId ?? later.activityId,
        evidence: [...earlier.evidence, ...later.evidence].toSorted(
          (a, b) => a.timestamp - b.timestamp
        ),
        uncertainBoundaries:
          earlier.uncertainBoundaries || later.uncertainBoundaries,
      },
    ]
  );
}

/** Applies one review step taken at `at` on `day`; the log records only steps that changed something. */
export function applyReview(
  timeline: WorkSuggestionTimeline,
  day: Interval,
  review: WorkSuggestionReview,
  at: number
): WorkSuggestionTimeline {
  const suggestions = Match.value(review).pipe(
    Match.discriminatorsExhaustive("kind")({
      opened: () => timeline.suggestions,
      accepted: ({ suggestionId, timeEntryId, edited }) =>
        decide(timeline, suggestionId, {
          kind: "accepted",
          timeEntryId,
          edited,
        }),
      dismissed: ({ suggestionId }) =>
        decide(timeline, suggestionId, { kind: "dismissed" }),
      split: ({ suggestionId, at: splitAt }) =>
        split(timeline, day, suggestionId, splitAt),
      merged: ({ suggestionId, nextSuggestionId }) =>
        merge(timeline, suggestionId, nextSuggestionId),
    })
  );

  return suggestions === null
    ? timeline
    : {
        ...timeline,
        suggestions,
        reviewLog: [
          ...timeline.reviewLog,
          { at, day: Struct.pick(day, ["start", "end"]), review },
        ],
      };
}
