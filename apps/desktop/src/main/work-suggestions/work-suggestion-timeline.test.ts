import { describe, expect, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/kernel";
import { DateTime } from "effect";

import type { GeneratedSuggestion } from "./ports.ts";
import {
  applyDecision,
  coveredBefore,
  dayView,
  emptyWorkSuggestionTimeline,
  generationStart,
  withGeneratedSuggestions,
} from "./work-suggestion-timeline.ts";
import type { WorkSuggestionTimeline } from "./work-suggestion-timeline.ts";

const dayStart = DateTime.makeUnsafe("2026-10-02T00:00:00Z");

const at = (hours: number, minutes = 0, seconds = 0) =>
  DateTime.add(dayStart, { hours, minutes, seconds });

const projectId = ProjectId.make("00000000-0000-7000-8000-000000000101");

const day = {
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  range: { start: dayStart, end: at(24) },
};

const empty = emptyWorkSuggestionTimeline;

const suggestion = (
  id: string,
  from: DateTime.Utc,
  to: DateTime.Utc,
  named: ProjectId | null = projectId
): GeneratedSuggestion => ({
  id,
  interval: { start: from, end: to },
  projectId: named,
  activityId: null,
  evidence: [],
});

const run = (
  timeline: WorkSuggestionTimeline,
  end: DateTime.Utc,
  ...suggestions: Array<GeneratedSuggestion>
) => {
  const start = generationStart(timeline, day.range, "remaining");

  return withGeneratedSuggestions(
    timeline,
    { end, suggestions },
    { start, end: day.range.end }
  );
};

const regenerate = (
  timeline: WorkSuggestionTimeline,
  ...suggestions: Array<GeneratedSuggestion>
) =>
  withGeneratedSuggestions(
    timeline,
    { end: day.range.end, suggestions },
    day.range
  );

const through = (
  timeline: WorkSuggestionTimeline,
  dayRange: typeof day = day
) => dayView(timeline, dayRange).through;

const startsAt = (timeline: WorkSuggestionTimeline, dayRange: typeof day) =>
  generationStart(timeline, dayRange.range, "remaining");

const spans = (timeline: WorkSuggestionTimeline) =>
  timeline.suggestions.map(({ id, interval, status }) => [
    id,
    interval.start,
    interval.end,
    status.kind,
  ]);

describe("generating a day in steps", () => {
  it("holds back the suggestion still in progress and starts the next run there", () => {
    const first = run(
      empty,
      at(11),
      suggestion("a", at(9), at(10)),
      suggestion("b", at(10), at(10, 59))
    );

    expect(spans(first)).toStrictEqual([["a", at(9), at(10), "pending"]]);
    expect(through(first)).toStrictEqual(at(10));
    expect(startsAt(first, day)).toStrictEqual(at(10));

    const second = run(first, at(12), suggestion("b", at(10), at(11)));

    expect(spans(second)).toStrictEqual([
      ["a", at(9), at(10), "pending"],
      ["b", at(10), at(11), "pending"],
    ]);
    expect(through(second)).toStrictEqual(at(11, 59));
  });

  it("reads the last minute again, so work too short to suggest yet keeps its start", () => {
    const early = run(empty, at(9, 0, 30));

    expect(startsAt(early, day)).toStrictEqual(at(8, 59, 30));
  });

  it("keeps the last suggestion of a day that is over", () => {
    const over = run(empty, at(24), suggestion("a", at(23), at(24)));

    expect(spans(over)).toStrictEqual([["a", at(23), at(24), "pending"]]);
    expect(through(over)).toStrictEqual(at(24));
    expect(startsAt(over, day)).toStrictEqual(at(24));
  });
});

describe("viewing the timeline by day", () => {
  it("keeps decisions and progress when the calendar's zone changes", () => {
    const reviewed = applyDecision(
      run(empty, at(13), suggestion("a", at(9), at(10))),
      { kind: "accepted", suggestionId: "a" }
    );

    // The same day two hours further east: it starts and ends two hours earlier.
    const east = { ...day, range: { start: at(-2), end: at(22) } };

    expect(through(reviewed, east)).toStrictEqual(at(12, 59));
    expect(dayView(reviewed, east).suggestions).toMatchObject([
      { id: "a", status: { kind: "accepted" } },
    ]);
    expect(startsAt(reviewed, east)).toStrictEqual(at(12, 59));
  });

  it("shows a day nothing covered yet as not generated", () => {
    const yesterday = { ...day, range: { start: at(-24), end: dayStart } };

    expect(
      dayView(run(empty, at(13), suggestion("a", at(9), at(10))), yesterday)
    ).toStrictEqual({ ...yesterday, through: null, suggestions: [] });
  });
});

describe("reviewing suggestions", () => {
  it("keeps a decision when the day is generated again", () => {
    const reviewed = applyDecision(
      regenerate(empty, suggestion("a", at(9), at(10))),
      { kind: "accepted", suggestionId: "a" }
    );

    expect(
      spans(regenerate(reviewed, suggestion("b", at(8), at(12))))
    ).toStrictEqual([
      [`b@${at(8).epochMilliseconds}`, at(8), at(9), "pending"],
      ["a", at(9), at(10), "accepted"],
      [`b@${at(10).epochMilliseconds}`, at(10), at(12), "pending"],
    ]);
  });

  it("keeps earlier pending suggestions in a later run and replaces them when regenerated", () => {
    const first = run(empty, at(11), suggestion("a", at(9), at(10)));

    expect(
      spans(run(first, at(12), suggestion("b", at(11), at(11, 55))))
    ).toStrictEqual([
      ["a", at(9), at(10), "pending"],
      ["b", at(11), at(11, 55), "pending"],
    ]);
    expect(
      spans(regenerate(first, suggestion("c", at(9), at(11))))
    ).toStrictEqual([["c", at(9), at(11), "pending"]]);
  });

  it("keeps the part of a pending suggestion before the day it regenerates", () => {
    const earlier = withGeneratedSuggestions(
      empty,
      {
        end: at(2),
        suggestions: [suggestion("a", at(-1), at(1))],
      },
      { start: at(-2), end: at(2) }
    );

    expect(spans(regenerate(earlier))).toStrictEqual([
      [`a@${at(-1).epochMilliseconds}`, at(-1), at(0), "pending"],
    ]);
  });

  it("drops pieces of new suggestions too short to review", () => {
    const reviewed = applyDecision(
      regenerate(empty, suggestion("a", at(9), at(10))),
      { kind: "dismissed", suggestionId: "a" }
    );

    const regenerated = regenerate(
      reviewed,
      suggestion("b", at(8, 55), at(10))
    );

    expect(regenerated.suggestions.map(({ id }) => id)).toStrictEqual(["a"]);
  });

  it("leaves the day unchanged on a repeated step", () => {
    const once = applyDecision(
      regenerate(empty, suggestion("a", at(9), at(10))),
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

describe("where covered time ends before an instant", () => {
  it("is unknown when nothing is covered", () => {
    expect(coveredBefore(empty, at(12))).toBeNull();
  });

  it("is the end of the last range covered earlier", () => {
    const covered = run(empty, at(11), suggestion("a", at(9), at(10)));

    expect(coveredBefore(covered, at(24))).toStrictEqual(at(10, 59));
  });

  it("stops at the instant when a covered range spans it", () => {
    const covered = run(empty, at(11), suggestion("a", at(9), at(10)));

    expect(coveredBefore(covered, at(5))).toStrictEqual(at(5));
  });
});
