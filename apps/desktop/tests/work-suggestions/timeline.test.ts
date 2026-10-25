import { describe, expect, it } from "@effect/vitest";
import type { WorkSuggestionReview } from "@recount/app-ui/host";
import { ProjectId, WorkspaceId } from "@recount/kernel";

import type { GeneratedSuggestion } from "../../src/main/work-suggestions/ports.ts";
import { applyReview } from "../../src/main/work-suggestions/work-suggestion-review.ts";
import {
  dayView,
  emptyWorkSuggestionTimeline,
  generationStart,
  withGeneratedSuggestions,
} from "../../src/main/work-suggestions/work-suggestion-timeline.ts";
import type { WorkSuggestionTimeline } from "../../src/main/work-suggestions/work-suggestion-timeline.ts";

const minute = 60_000;

const dayStart = Date.parse("2026-10-02T00:00:00Z");

const hour = (h: number) => dayStart + h * 60 * minute;

const projectId = ProjectId.make("00000000-0000-7000-8000-000000000101");

const day = {
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  start: dayStart,
  end: hour(24),
};

const empty = emptyWorkSuggestionTimeline;

const suggestion = (
  id: string,
  from: number,
  to: number,
  named: ProjectId | null = projectId
): GeneratedSuggestion => ({
  id,
  start: from,
  end: to,
  projectId: named,
  activityId: null,
  evidence: [],
});

/** A run over the day's remaining time whose evidence ended at `end`. */
const run = (
  timeline: WorkSuggestionTimeline,
  end: number,
  ...suggestions: Array<GeneratedSuggestion>
) => {
  const start = generationStart(timeline, day, "remaining");

  return withGeneratedSuggestions(
    timeline,
    {
      end,
      suggestions,
      failure: null,
    },
    { start, end: day.end }
  );
};

const regenerate = (
  timeline: WorkSuggestionTimeline,
  ...suggestions: Array<GeneratedSuggestion>
) =>
  withGeneratedSuggestions(
    timeline,
    {
      end: day.end,
      suggestions,
      failure: null,
    },
    day
  );

const review = (timeline: WorkSuggestionTimeline, step: WorkSuggestionReview) =>
  applyReview(timeline, day, step);

const through = (timeline: WorkSuggestionTimeline) =>
  dayView(timeline, day).through;

const spans = (timeline: WorkSuggestionTimeline) =>
  timeline.suggestions.map(({ id, start, end, status }) => [
    id,
    start,
    end,
    status.kind,
  ]);

describe("generating a day in steps", () => {
  it("holds back the suggestion still in progress and starts the next run there", () => {
    const first = run(
      empty,
      hour(11),
      suggestion("a", hour(9), hour(10)),
      suggestion("b", hour(10), hour(11) - minute)
    );

    expect(spans(first)).toStrictEqual([["a", hour(9), hour(10), "pending"]]);
    expect(through(first)).toBe(hour(10));
    expect(generationStart(first, day, "remaining")).toBe(hour(10));

    const second = run(first, hour(12), suggestion("b", hour(10), hour(11)));

    expect(spans(second)).toStrictEqual([
      ["a", hour(9), hour(10), "pending"],
      ["b", hour(10), hour(11), "pending"],
    ]);
    expect(through(second)).toBe(hour(12));
  });

  it("keeps the last suggestion of a day that is over", () => {
    const over = run(empty, hour(24), suggestion("a", hour(23), hour(24)));

    expect(spans(over)).toStrictEqual([["a", hour(23), hour(24), "pending"]]);
    expect(through(over)).toBe(hour(24));
    expect(generationStart(over, day, "remaining")).toBe(day.end);
  });
});

describe("viewing the timeline by day", () => {
  it("keeps decisions and progress when the calendar's zone changes", () => {
    const reviewed = review(
      run(empty, hour(13), suggestion("a", hour(9), hour(10))),
      { kind: "accepted", suggestionId: "a" }
    );

    // The same day two hours further east: it starts and ends two hours earlier.
    const east = { ...day, start: hour(-2), end: hour(22) };

    expect(dayView(reviewed, east)).toMatchObject({
      through: hour(13),
      suggestions: [{ id: "a", status: { kind: "accepted" } }],
    });
    expect(generationStart(reviewed, east, "remaining")).toBe(hour(13));
  });

  it("shows a day nothing covered yet as not generated", () => {
    const yesterday = { ...day, start: hour(-24), end: day.start };

    expect(
      dayView(
        run(empty, hour(13), suggestion("a", hour(9), hour(10))),
        yesterday
      )
    ).toStrictEqual({ ...yesterday, through: null, suggestions: [] });
  });
});

describe("reviewing suggestions", () => {
  it("keeps a decision when the day is generated again", () => {
    const reviewed = review(
      regenerate(empty, suggestion("a", hour(9), hour(10))),
      { kind: "accepted", suggestionId: "a" }
    );

    expect(
      spans(regenerate(reviewed, suggestion("b", hour(8), hour(12))))
    ).toStrictEqual([
      [`b@${hour(8)}`, hour(8), hour(9), "pending"],
      ["a", hour(9), hour(10), "accepted"],
      [`b@${hour(10)}`, hour(10), hour(12), "pending"],
    ]);
  });

  it("keeps earlier pending suggestions in a later run and replaces them when regenerated", () => {
    const first = run(empty, hour(11), suggestion("a", hour(9), hour(10)));

    expect(
      spans(
        run(first, hour(12), suggestion("b", hour(11), hour(12) - 5 * minute))
      )
    ).toStrictEqual([
      ["a", hour(9), hour(10), "pending"],
      ["b", hour(11), hour(12) - 5 * minute, "pending"],
    ]);
    expect(
      spans(regenerate(first, suggestion("c", hour(9), hour(11))))
    ).toStrictEqual([["c", hour(9), hour(11), "pending"]]);
  });

  it("keeps the part of a pending suggestion before the day it regenerates", () => {
    const earlier = withGeneratedSuggestions(
      empty,
      {
        end: hour(2),
        suggestions: [suggestion("a", hour(-1), hour(1))],
        failure: null,
      },
      { start: hour(-2), end: hour(2) }
    );

    expect(spans(regenerate(earlier))).toStrictEqual([
      [`a@${hour(-1)}`, hour(-1), hour(0), "pending"],
    ]);
  });

  it("drops pieces of new suggestions too short to review", () => {
    const reviewed = review(
      regenerate(empty, suggestion("a", hour(9), hour(10))),
      { kind: "dismissed", suggestionId: "a" }
    );

    const regenerated = regenerate(
      reviewed,
      suggestion("b", hour(9) - 5 * minute, hour(10))
    );

    expect(regenerated.suggestions.map(({ id }) => id)).toStrictEqual(["a"]);
  });

  it("splits a pending suggestion and merges it back into the earlier piece", () => {
    const split = review(
      regenerate(empty, suggestion("a", hour(9), hour(11))),
      { kind: "split", suggestionId: "a", at: hour(10) }
    );

    expect(split.suggestions.map(({ id, end }) => [id, end])).toStrictEqual([
      ["a", hour(10)],
      [`a@${hour(10)}`, hour(11)],
    ]);

    const merged = review(split, {
      kind: "merged",
      suggestionId: `a@${hour(10)}`,
      nextSuggestionId: "a",
    });

    expect(
      merged.suggestions.map(({ id, start, end }) => [id, start, end])
    ).toStrictEqual([["a", hour(9), hour(11)]]);
  });

  it("does not merge over a decided suggestion", () => {
    const decided = review(
      regenerate(
        empty,
        suggestion("a", hour(9), hour(10)),
        suggestion("b", hour(10), hour(11)),
        suggestion("c", hour(11), hour(12))
      ),
      { kind: "accepted", suggestionId: "b" }
    );

    expect(
      review(decided, {
        kind: "merged",
        suggestionId: "a",
        nextSuggestionId: "c",
      })
    ).toBe(decided);
  });

  it("keeps the earlier suggestion's project and falls back to the later one's", () => {
    const merged = review(
      regenerate(
        empty,
        suggestion("a", hour(9), hour(10), null),
        suggestion("b", hour(10), hour(11))
      ),
      { kind: "merged", suggestionId: "a", nextSuggestionId: "b" }
    );

    expect(merged.suggestions).toMatchObject([{ id: "a", projectId }]);
  });

  it("leaves the day unchanged on a repeated or impossible step", () => {
    const once = review(regenerate(empty, suggestion("a", hour(9), hour(10))), {
      kind: "dismissed",
      suggestionId: "a",
    });

    expect(review(once, { kind: "dismissed", suggestionId: "a" })).toBe(once);
    expect(
      review(once, { kind: "split", suggestionId: "a", at: hour(12) })
    ).toBe(once);
  });
});
