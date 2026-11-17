import { describe, expect, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/kernel";
import { DateTime } from "effect";

import type { GeneratedSuggestion } from "./ports.ts";
import {
  applyDecision,
  dayView,
  emptyWorkSuggestionTimeline,
  generationStart,
  withGeneratedSuggestions,
} from "./work-suggestion-timeline.ts";
import type { WorkSuggestionTimeline } from "./work-suggestion-timeline.ts";

const minute = 60_000;

const dayStart = Date.parse("2026-10-02T00:00:00Z");

const hour = (h: number) => dayStart + h * 60 * minute;

const periodOf = (start: number, end: number) => ({
  start: DateTime.makeUnsafe(start),
  end: DateTime.makeUnsafe(end),
});

const projectId = ProjectId.make("00000000-0000-7000-8000-000000000101");

const day = {
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  period: periodOf(dayStart, hour(24)),
};

const empty = emptyWorkSuggestionTimeline;

const suggestion = (
  id: string,
  from: number,
  to: number,
  named: ProjectId | null = projectId
): GeneratedSuggestion => ({
  id,
  period: periodOf(from, to),
  projectId: named,
  activityId: null,
  evidence: [],
});

const run = (
  timeline: WorkSuggestionTimeline,
  end: number,
  ...suggestions: Array<GeneratedSuggestion>
) => {
  const start = generationStart(timeline, day.period, "remaining");

  return withGeneratedSuggestions(
    timeline,
    { end: DateTime.makeUnsafe(end), suggestions },
    { start, end: day.period.end }
  );
};

const regenerate = (
  timeline: WorkSuggestionTimeline,
  ...suggestions: Array<GeneratedSuggestion>
) =>
  withGeneratedSuggestions(
    timeline,
    { end: day.period.end, suggestions },
    day.period
  );

const through = (
  timeline: WorkSuggestionTimeline,
  dayRange: typeof day = day
) => dayView(timeline, dayRange).through?.epochMilliseconds ?? null;

const startsAt = (timeline: WorkSuggestionTimeline, dayRange: typeof day) =>
  generationStart(timeline, dayRange.period, "remaining").epochMilliseconds;

const spans = (timeline: WorkSuggestionTimeline) =>
  timeline.suggestions.map(({ id, period, status }) => [
    id,
    period.start.epochMilliseconds,
    period.end.epochMilliseconds,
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
    expect(startsAt(first, day)).toBe(hour(10));

    const second = run(first, hour(12), suggestion("b", hour(10), hour(11)));

    expect(spans(second)).toStrictEqual([
      ["a", hour(9), hour(10), "pending"],
      ["b", hour(10), hour(11), "pending"],
    ]);
    expect(through(second)).toBe(hour(12) - minute);
  });

  it("reads the last minute again, so work too short to suggest yet keeps its start", () => {
    const early = run(empty, hour(9) + 30_000);

    expect(startsAt(early, day)).toBe(hour(9) - 30_000);
  });

  it("keeps the last suggestion of a day that is over", () => {
    const over = run(empty, hour(24), suggestion("a", hour(23), hour(24)));

    expect(spans(over)).toStrictEqual([["a", hour(23), hour(24), "pending"]]);
    expect(through(over)).toBe(hour(24));
    expect(startsAt(over, day)).toBe(hour(24));
  });
});

describe("viewing the timeline by day", () => {
  it("keeps decisions and progress when the calendar's zone changes", () => {
    const reviewed = applyDecision(
      run(empty, hour(13), suggestion("a", hour(9), hour(10))),
      { kind: "accepted", suggestionId: "a" }
    );

    // The same day two hours further east: it starts and ends two hours earlier.
    const east = { ...day, period: periodOf(hour(-2), hour(22)) };

    expect(through(reviewed, east)).toBe(hour(13) - minute);
    expect(dayView(reviewed, east).suggestions).toMatchObject([
      { id: "a", status: { kind: "accepted" } },
    ]);
    expect(startsAt(reviewed, east)).toBe(hour(13) - minute);
  });

  it("shows a day nothing covered yet as not generated", () => {
    const yesterday = { ...day, period: periodOf(hour(-24), dayStart) };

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
    const reviewed = applyDecision(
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
        end: DateTime.makeUnsafe(hour(2)),
        suggestions: [suggestion("a", hour(-1), hour(1))],
      },
      periodOf(hour(-2), hour(2))
    );

    expect(spans(regenerate(earlier))).toStrictEqual([
      [`a@${hour(-1)}`, hour(-1), hour(0), "pending"],
    ]);
  });

  it("drops pieces of new suggestions too short to review", () => {
    const reviewed = applyDecision(
      regenerate(empty, suggestion("a", hour(9), hour(10))),
      { kind: "dismissed", suggestionId: "a" }
    );

    const regenerated = regenerate(
      reviewed,
      suggestion("b", hour(9) - 5 * minute, hour(10))
    );

    expect(regenerated.suggestions.map(({ id }) => id)).toStrictEqual(["a"]);
  });

  it("leaves the day unchanged on a repeated step", () => {
    const once = applyDecision(
      regenerate(empty, suggestion("a", hour(9), hour(10))),
      {
        kind: "dismissed",
        suggestionId: "a",
      }
    );

    expect(applyDecision(once, { kind: "dismissed", suggestionId: "a" })).toBe(
      once
    );
  });
});
