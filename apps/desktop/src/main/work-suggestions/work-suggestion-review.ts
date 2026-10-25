import type {
  ReviewedWorkSuggestion,
  WorkSuggestionReview,
  WorkSuggestionStatus,
} from "@recount/app-ui/host";
import { Match } from "effect";

import { byStart, overlaps } from "./suggestion-intervals.ts";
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

  // Each part stays where the day can show it.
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
      { ...suggestion, end: at },
      { ...suggestion, id: `${suggestion.id}@${at}`, start: at },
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
      },
    ]
  );
}

/** Applies one review step on `day`. */
export function applyReview(
  timeline: WorkSuggestionTimeline,
  day: Interval,
  review: WorkSuggestionReview
): WorkSuggestionTimeline {
  const suggestions = Match.value(review).pipe(
    Match.discriminatorsExhaustive("kind")({
      accepted: ({ suggestionId }) =>
        decide(timeline, suggestionId, { kind: "accepted" }),
      dismissed: ({ suggestionId }) =>
        decide(timeline, suggestionId, { kind: "dismissed" }),
      split: ({ suggestionId, at: splitAt }) =>
        split(timeline, day, suggestionId, splitAt),
      merged: ({ suggestionId, nextSuggestionId }) =>
        merge(timeline, suggestionId, nextSuggestionId),
    })
  );

  return suggestions === null ? timeline : { ...timeline, suggestions };
}
