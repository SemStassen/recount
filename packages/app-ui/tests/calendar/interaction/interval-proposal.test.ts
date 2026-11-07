import { describe, expect, it } from "@effect/vitest";
import { DateTime, Duration, Schema } from "effect";

import {
  getCalendarResizePieces,
  proposeCalendarInterval,
} from "../../../src/features/time-tracking/calendar/interaction/calendar-interval-proposal.ts";
import type {
  CalendarHit,
  CalendarProposalIntent,
} from "../../../src/features/time-tracking/calendar/interaction/calendar-interval-proposal.ts";
import { makeCalendarScale } from "../../../src/features/time-tracking/calendar/layout/calendar-time-scale.ts";
import { timeEntryStep } from "../../../src/features/time-tracking/time-entry-interval.ts";
import { startOfDayInZone } from "../../../src/lib/utils/date-time.ts";

const utc = DateTime.makeUnsafe;

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const day = (iso: string) => startOfDayInZone(utc(iso), zone);

const interval = (start: string, stop: string) => ({
  startedAt: utc(start),
  stoppedAt: utc(stop),
});

const hit = (iso: string): CalendarHit => ({
  instant: utc(iso),
  floor: utc(iso),
  nearest: utc(iso),
});

const intent = (
  mode: CalendarProposalIntent["mode"],
  original: ReturnType<typeof interval>,
  anchor = original.startedAt
): CalendarProposalIntent => ({
  mode,
  original,
  anchor,
  rangeStart: utc("2026-10-19T00:00:00Z"),
  rangeEnd: utc("2026-10-26T00:00:00Z"),
});

describe("calendar interval proposals", () => {
  it("moves across days without changing duration or original seconds", () => {
    const original = interval("2026-10-19T09:07:31Z", "2026-10-19T09:12:54Z");

    const result = proposeCalendarInterval(
      intent("move", original),
      hit("2026-10-20T09:07:31Z")
    );

    expect(result).toStrictEqual(
      interval("2026-10-20T09:07:31Z", "2026-10-20T09:12:54Z")
    );
  });

  it("preserves the full interval when a continuation is grabbed", () => {
    const original = interval("2026-10-19T23:00:00Z", "2026-10-20T02:00:00Z");

    const result = proposeCalendarInterval(
      intent("move", original, utc("2026-10-20T01:00:00Z")),
      hit("2026-10-21T01:00:00Z")
    );

    expect(result).toStrictEqual(
      interval("2026-10-20T23:00:00Z", "2026-10-21T02:00:00Z")
    );
  });

  it("flips a dragged start across the fixed end and back in the same gesture", () => {
    const original = interval("2026-10-19T09:00:00Z", "2026-10-19T10:00:00Z");
    const drag = intent("start", original);
    expect(
      proposeCalendarInterval(drag, hit("2026-10-20T11:00:00Z"))
    ).toStrictEqual(interval("2026-10-19T10:00:00Z", "2026-10-20T11:00:00Z"));
    expect(
      proposeCalendarInterval(drag, hit("2026-10-19T08:30:00Z"))
    ).toStrictEqual(interval("2026-10-19T08:30:00Z", "2026-10-19T10:00:00Z"));
  });

  it("flips a dragged stop above its fixed start across dates", () => {
    const original = interval("2026-10-20T09:00:00Z", "2026-10-20T10:00:00Z");
    const drag = intent("stop", original, original.stoppedAt);
    expect(
      proposeCalendarInterval(drag, hit("2026-10-19T10:00:00Z"))
    ).toStrictEqual(interval("2026-10-19T10:00:00Z", "2026-10-20T09:00:00Z"));
  });

  it("resizes from the data endpoint rather than its padded visual edge", () => {
    const original = interval("2026-10-19T09:00:00Z", "2026-10-19T09:05:00Z");
    const drag = intent("stop", original, utc("2026-10-19T09:20:00Z"));
    expect(
      proposeCalendarInterval(drag, hit("2026-10-19T09:25:00Z"))
    ).toStrictEqual(interval("2026-10-19T09:00:00Z", "2026-10-19T09:05:00Z"));
    expect(
      proposeCalendarInterval(drag, hit("2026-10-19T09:35:00Z"))
    ).toStrictEqual(interval("2026-10-19T09:00:00Z", "2026-10-19T09:20:00Z"));
  });

  it("keeps a resized entry at least one step long when its endpoints meet", () => {
    const original = interval("2026-10-19T10:07:00Z", "2026-10-19T10:22:00Z");
    const drag = intent("stop", original, original.stoppedAt);
    expect(
      proposeCalendarInterval(drag, hit("2026-10-19T10:07:00Z"))
    ).toStrictEqual(interval("2026-10-19T10:07:00Z", "2026-10-19T10:22:00Z"));
  });

  it("creates in either direction, with a one-step minimum at midnight", () => {
    const point = interval("2026-10-20T09:00:00Z", "2026-10-20T09:00:00Z");
    const drag = intent("create", point);
    expect(
      proposeCalendarInterval(drag, hit("2026-10-19T09:00:00Z"))
    ).toStrictEqual(interval("2026-10-19T09:00:00Z", "2026-10-20T09:00:00Z"));
    expect(
      proposeCalendarInterval(drag, hit("2026-10-21T09:00:00Z"))
    ).toStrictEqual(interval("2026-10-20T09:00:00Z", "2026-10-21T09:00:00Z"));
    const boundary = interval("2026-10-26T00:00:00Z", "2026-10-26T00:00:00Z");
    expect(
      proposeCalendarInterval(
        intent("create", boundary),
        hit("2026-10-26T00:00:00Z")
      )
    ).toStrictEqual(interval("2026-10-25T23:45:00Z", "2026-10-26T00:00:00Z"));
  });

  it("keeps elapsed duration through the fall-back transition", () => {
    const original = interval("2026-10-24T00:45:00Z", "2026-10-24T01:15:00Z");

    const moved = proposeCalendarInterval(
      intent("move", original),
      hit("2026-10-25T00:45:00Z")
    );

    expect(
      moved.stoppedAt.epochMilliseconds - moved.startedAt.epochMilliseconds
    ).toBe(30 * 60_000);
    expect(moved).toStrictEqual(
      interval("2026-10-25T00:45:00Z", "2026-10-25T01:15:00Z")
    );
  });
});

describe("real resize endpoints", () => {
  it("does not add handles at midnight continuations", () => {
    const entry = {
      id: "overnight",
      ...interval("2026-10-19T21:00:00Z", "2026-10-20T01:00:00Z"),
    };

    const monday = makeCalendarScale(day("2026-10-19T12:00:00Z"), 7);
    const tuesday = makeCalendarScale(day("2026-10-20T12:00:00Z"), 7);

    const first = getCalendarResizePieces(
      entry,
      monday.layout([entry]).get(entry.id) ?? []
    );

    const second = getCalendarResizePieces(
      entry,
      tuesday.layout([entry]).get(entry.id) ?? []
    );

    expect(first.start).not.toBeNull();
    expect(first.stop).toBeNull();
    expect(second.start).toBeNull();
    expect(second.stop).not.toBeNull();
  });

  it("places a midnight stop on the preceding day's final piece", () => {
    const entry = {
      id: "midnight",
      ...interval("2026-10-19T21:00:00Z", "2026-10-19T22:00:00Z"),
    };

    const scale = makeCalendarScale(day("2026-10-19T12:00:00Z"), 7);

    const handles = getCalendarResizePieces(
      entry,
      scale.layout([entry]).get(entry.id) ?? []
    );

    expect(handles.stop?.endUtc).toStrictEqual(entry.stoppedAt);
  });

  it("follows chronological endpoints when the stop is visually above the start", () => {
    const entry = {
      id: "backwards",
      ...interval("2026-10-25T00:45:00Z", "2026-10-25T01:15:00Z"),
    };

    const scale = makeCalendarScale(day("2026-10-25T12:00:00Z"), 7);

    const handles = getCalendarResizePieces(
      entry,
      scale.layout([entry]).get(entry.id) ?? []
    );

    expect(handles.start?.leftPercent).toBe(0);
    expect(handles.stop?.leftPercent).toBe(50);
    expect(handles.stop?.topPercent).toBeLessThan(
      handles.start?.topPercent ?? 0
    );
  });
});

const stepMillis = Duration.toMillis(timeEntryStep);

const rangeStart = utc("2026-10-19T00:00:00Z").epochMilliseconds;

const rangeEnd = utc("2026-10-26T00:00:00Z").epochMilliseconds;

const millisBetween = (minimum: number, maximum: number) =>
  Schema.Int.check(Schema.isBetween({ minimum, maximum }));

const proposal = (
  mode: CalendarProposalIntent["mode"],
  start: number,
  stop: number,
  hitMillis: number
) =>
  proposeCalendarInterval(
    {
      mode,
      original: { startedAt: utc(start), stoppedAt: utc(stop) },
      anchor: utc(start),
      rangeStart: utc(rangeStart),
      rangeEnd: utc(rangeEnd),
    },
    {
      instant: utc(hitMillis),
      floor: utc(Math.floor(hitMillis / stepMillis) * stepMillis),
      nearest: utc(Math.round(hitMillis / stepMillis) * stepMillis),
    }
  );

const proposalInput = {
  start: millisBetween(rangeStart, rangeEnd - 1),
  length: millisBetween(1, rangeEnd - rangeStart),
  // Hits reach two days past each edge of the visible range.
  hit: millisBetween(rangeStart - 2 * 86_400_000, rangeEnd + 2 * 86_400_000),
};

describe("calendar interval proposal properties", () => {
  it.prop(
    "creates and resizes to a non-empty interval inside the range",
    {
      ...proposalInput,
      mode: Schema.Literals(["create", "start", "stop"]),
    },
    ({ start, length, hit: hitMillis, mode }) => {
      const stop = Math.min(rangeEnd, start + length);
      const result = proposal(mode, start, stop, hitMillis);

      const resultStart = result.startedAt.epochMilliseconds;
      const resultStop = result.stoppedAt.epochMilliseconds;

      expect(resultStart).toBeLessThan(resultStop);
      expect(resultStart).toBeGreaterThanOrEqual(rangeStart);
      expect(resultStop).toBeLessThanOrEqual(rangeEnd);

      if (mode !== "create") {
        const fixed = mode === "start" ? stop : start;

        expect([resultStart, resultStop]).toContain(fixed);
      }
    }
  );

  it.prop(
    "moves by whole steps and keeps the duration",
    proposalInput,
    ({ start, length, hit: hitMillis }) => {
      const stop = start + length;
      const result = proposal("move", start, stop, hitMillis);

      const shift = result.startedAt.epochMilliseconds - start;

      expect(Math.abs(shift % stepMillis)).toBe(0);
      expect(result.stoppedAt.epochMilliseconds - stop).toBe(shift);
    }
  );
});
