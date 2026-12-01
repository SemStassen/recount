import { describe, expect, it } from "@effect/vitest";
import type { WorkSuggestionDayRange } from "@recount/app-ui/host";
import { ProjectId, WorkspaceId } from "@recount/kernel";
import { DateTime } from "effect";

import type { GeneratedSuggestion } from "../../src/main/work-suggestions/ports.ts";
import {
  applyDecision,
  coveredBefore,
  dayView,
  emptyWorkSuggestionTimeline,
  generationStart,
  withGeneratedSuggestions,
} from "../../src/main/work-suggestions/work-suggestion-timeline.ts";
import type { WorkSuggestionTimeline } from "../../src/main/work-suggestions/work-suggestion-timeline.ts";

const dayStart = DateTime.makeUnsafe("2026-10-02T00:00:00Z");

const atHour = (hours: number, minutes = 0, seconds = 0) =>
  DateTime.add(dayStart, { hours, minutes, seconds });

const projectId = ProjectId.make("00000000-0000-7000-8000-000000000101");

const dayRange = {
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  range: { start: dayStart, end: atHour(24) },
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

const generateUpTo = (
  timeline: WorkSuggestionTimeline,
  end: DateTime.Utc,
  ...suggestions: Array<GeneratedSuggestion>
) => {
  const start = generationStart(timeline, dayRange.range, "remaining");

  return withGeneratedSuggestions(
    timeline,
    { end, suggestions },
    { start, end: dayRange.range.end }
  );
};

const regenerate = (
  timeline: WorkSuggestionTimeline,
  ...suggestions: Array<GeneratedSuggestion>
) =>
  withGeneratedSuggestions(
    timeline,
    { end: dayRange.range.end, suggestions },
    dayRange.range
  );

const through = (
  timeline: WorkSuggestionTimeline,
  shownDayRange: WorkSuggestionDayRange
) => dayView(timeline, shownDayRange).through;

const nextRunStart = (
  timeline: WorkSuggestionTimeline,
  shownDayRange: WorkSuggestionDayRange
) => generationStart(timeline, shownDayRange.range, "remaining");

const spans = (timeline: WorkSuggestionTimeline) =>
  timeline.suggestions.map(({ id, interval, status }) => [
    id,
    interval.start,
    interval.end,
    status.kind,
  ]);

describe("generating a day in steps", () => {
  it("holds back the suggestion still in progress and starts the next run there", () => {
    const first = generateUpTo(
      empty,
      atHour(11),
      suggestion("a", atHour(9), atHour(10)),
      suggestion("b", atHour(10), atHour(10, 59))
    );

    expect(spans(first)).toStrictEqual([
      ["a", atHour(9), atHour(10), "pending"],
    ]);
    expect(through(first, dayRange)).toStrictEqual(atHour(10));
    expect(nextRunStart(first, dayRange)).toStrictEqual(atHour(10));

    const second = generateUpTo(
      first,
      atHour(12),
      suggestion("b", atHour(10), atHour(11))
    );

    expect(spans(second)).toStrictEqual([
      ["a", atHour(9), atHour(10), "pending"],
      ["b", atHour(10), atHour(11), "pending"],
    ]);
    expect(through(second, dayRange)).toStrictEqual(atHour(11, 59));
  });

  it("reads the last minute again, so work too short to suggest yet keeps its start", () => {
    const early = generateUpTo(empty, atHour(9, 0, 30));

    expect(nextRunStart(early, dayRange)).toStrictEqual(atHour(8, 59, 30));
  });

  it("keeps the last suggestion of a day that is over", () => {
    const over = generateUpTo(
      empty,
      atHour(24),
      suggestion("a", atHour(23), atHour(24))
    );

    expect(spans(over)).toStrictEqual([
      ["a", atHour(23), atHour(24), "pending"],
    ]);
    expect(through(over, dayRange)).toStrictEqual(atHour(24));
    expect(nextRunStart(over, dayRange)).toStrictEqual(atHour(24));
  });
});

describe("viewing the timeline by day", () => {
  it("keeps decisions and progress when the calendar's zone changes", () => {
    const reviewed = applyDecision(
      generateUpTo(empty, atHour(13), suggestion("a", atHour(9), atHour(10))),
      { kind: "accepted", suggestionId: "a" }
    );

    // The same day two hours further east: it starts and ends two hours earlier.
    const eastDayRange = {
      ...dayRange,
      range: { start: atHour(-2), end: atHour(22) },
    };

    expect(through(reviewed, eastDayRange)).toStrictEqual(atHour(12, 59));
    expect(dayView(reviewed, eastDayRange).suggestions).toMatchObject([
      { id: "a", status: { kind: "accepted" } },
    ]);
    expect(nextRunStart(reviewed, eastDayRange)).toStrictEqual(atHour(12, 59));
  });

  it("shows a day nothing covered yet as not generated", () => {
    const yesterdayRange = {
      ...dayRange,
      range: { start: atHour(-24), end: dayStart },
    };

    expect(
      dayView(
        generateUpTo(empty, atHour(13), suggestion("a", atHour(9), atHour(10))),
        yesterdayRange
      )
    ).toStrictEqual({ ...yesterdayRange, through: null, suggestions: [] });
  });
});

describe("reviewing suggestions", () => {
  it("keeps a decision when the day is generated again", () => {
    const reviewed = applyDecision(
      regenerate(empty, suggestion("a", atHour(9), atHour(10))),
      { kind: "accepted", suggestionId: "a" }
    );

    expect(
      spans(regenerate(reviewed, suggestion("b", atHour(8), atHour(12))))
    ).toStrictEqual([
      [`b@${atHour(8).epochMilliseconds}`, atHour(8), atHour(9), "pending"],
      ["a", atHour(9), atHour(10), "accepted"],
      [`b@${atHour(10).epochMilliseconds}`, atHour(10), atHour(12), "pending"],
    ]);
  });

  it("keeps earlier pending suggestions in a later run and replaces them when regenerated", () => {
    const first = generateUpTo(
      empty,
      atHour(11),
      suggestion("a", atHour(9), atHour(10))
    );

    expect(
      spans(
        generateUpTo(
          first,
          atHour(12),
          suggestion("b", atHour(11), atHour(11, 55))
        )
      )
    ).toStrictEqual([
      ["a", atHour(9), atHour(10), "pending"],
      ["b", atHour(11), atHour(11, 55), "pending"],
    ]);
    expect(
      spans(regenerate(first, suggestion("c", atHour(9), atHour(11))))
    ).toStrictEqual([["c", atHour(9), atHour(11), "pending"]]);
  });

  it("keeps the part of a pending suggestion before the day it regenerates", () => {
    const earlier = withGeneratedSuggestions(
      empty,
      {
        end: atHour(2),
        suggestions: [suggestion("a", atHour(-1), atHour(1))],
      },
      { start: atHour(-2), end: atHour(2) }
    );

    expect(spans(regenerate(earlier))).toStrictEqual([
      [`a@${atHour(-1).epochMilliseconds}`, atHour(-1), atHour(0), "pending"],
    ]);
  });

  it("drops pieces of new suggestions too short to review", () => {
    const reviewed = applyDecision(
      regenerate(empty, suggestion("a", atHour(9), atHour(10))),
      { kind: "dismissed", suggestionId: "a" }
    );

    const regenerated = regenerate(
      reviewed,
      suggestion("b", atHour(8, 55), atHour(10))
    );

    expect(regenerated.suggestions.map(({ id }) => id)).toStrictEqual(["a"]);
  });

  it("leaves the day unchanged on a repeated step", () => {
    const once = applyDecision(
      regenerate(empty, suggestion("a", atHour(9), atHour(10))),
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
    expect(coveredBefore(empty, atHour(12))).toBeNull();
  });

  it("is the end of the last range covered earlier", () => {
    const covered = generateUpTo(
      empty,
      atHour(11),
      suggestion("a", atHour(9), atHour(10))
    );

    expect(coveredBefore(covered, atHour(24))).toStrictEqual(atHour(10, 59));
  });

  it("stops at the instant when a covered range spans it", () => {
    const covered = generateUpTo(
      empty,
      atHour(11),
      suggestion("a", atHour(9), atHour(10))
    );

    expect(coveredBefore(covered, atHour(5))).toStrictEqual(atHour(5));
  });
});
