import type {
  ReviewedWorkSuggestion,
  WorkSuggestionReview,
  WorkSuggestionStatus,
} from "@recount/app-ui/host";
import { Match, Struct } from "effect";

import { byStart, overlaps, slice } from "./suggestion-intervals.ts";
import type { Interval } from "./suggestion-intervals.ts";
import type { WorkSuggestionTimeline } from "./work-suggestion-timeline.ts";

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
