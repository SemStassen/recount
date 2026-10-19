import { DateTime } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  getCalendarResizePieces,
  proposeCalendarInterval,
} from "../../src/features/time-tracking/calendar/calendar-interaction.ts";
import type {
  CalendarInteractionHit,
  CalendarInteractionIntent,
} from "../../src/features/time-tracking/calendar/calendar-interaction.ts";
import { createCalendarScale } from "../../src/features/time-tracking/calendar/calendar-time-scale.ts";
import { startOfDayInZone } from "../../src/lib/utils/date-time.ts";

const utc = DateTime.makeUnsafe;

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const day = (iso: string) => startOfDayInZone(utc(iso), zone);

const interval = (start: string, stop: string) => ({
  startedAt: utc(start),
  stoppedAt: utc(stop),
});

const hit = (iso: string): CalendarInteractionHit => ({
  instant: utc(iso),
  floor: utc(iso),
  nearest: utc(iso),
});

const intent = (
  mode: CalendarInteractionIntent["mode"],
  original: ReturnType<typeof interval>,
  anchor = original.startedAt
): CalendarInteractionIntent => ({
  mode,
  original,
  anchor,
  rangeStart: utc("2026-10-19T00:00:00Z"),
  rangeEnd: utc("2026-10-26T00:00:00Z"),
});

describe("calendar inverse projection", () => {
  it.each(["day", "week"] as const)(
    "round-trips instants through %s layout on ordinary and transition days",
    (view) => {
      for (const iso of [
        "2026-03-29T12:00:00Z",
        "2026-10-25T12:00:00Z",
        "2026-10-26T12:00:00Z",
      ]) {
        const scale = createCalendarScale(day(iso), view);

        for (
          let millis = scale.startUtc.epochMilliseconds;
          millis < scale.endUtc.epochMilliseconds;
          millis += 13 * 60_000
        ) {
          const position = scale.getInstantPosition(utc(millis));

          const resolved = scale.getInstantAtPosition(
            position.topPercent,
            position.leftPercent + position.widthPercent / 2
          );

          expect(resolved).not.toBeNull();
          expect(
            Math.abs((resolved?.epochMilliseconds ?? 0) - millis)
          ).toBeLessThan(1);
        }
      }
    }
  );

  it("uses horizontal occurrence lanes to disambiguate the repeated hour", () => {
    const scale = createCalendarScale(day("2026-10-25T12:00:00Z"), "week");
    expect(scale.getInstantAtPosition((135 / 1440) * 100, 25)).toStrictEqual(
      utc("2026-10-25T00:15:00Z")
    );
    expect(scale.getInstantAtPosition((135 / 1440) * 100, 75)).toStrictEqual(
      utc("2026-10-25T01:15:00Z")
    );
  });

  it("rejects a skipped clock time even when snapping could reach an available time", () => {
    const scale = createCalendarScale(day("2026-03-29T12:00:00Z"), "week");
    expect(scale.getInstantAtPosition((179 / 1440) * 100, 50, 15)).toBeNull();
    expect(scale.getInstantAtPosition((180 / 1440) * 100, 50)).toStrictEqual(
      utc("2026-03-29T01:00:00Z")
    );
  });

  it("keeps rounding at the end of the first repeated occurrence on its boundary", () => {
    const scale = createCalendarScale(day("2026-10-25T12:00:00Z"), "week");
    expect(
      scale.getInstantAtPosition((179 / 1440) * 100, 25, 15)
    ).toStrictEqual(utc("2026-10-25T01:00:00Z"));
    expect(
      scale.getInstantAtPosition((179 / 1440) * 100, 75, 15)
    ).toStrictEqual(utc("2026-10-25T02:00:00Z"));
  });

  it("handles a half-hour clock change and the exclusive day end", () => {
    const lordHowe = startOfDayInZone(
      utc("2026-04-05T12:00:00Z"),
      DateTime.zoneMakeNamedUnsafe("Australia/Lord_Howe")
    );

    const scale = createCalendarScale(lordHowe, "week");
    const first = scale.getInstantAtPosition((105 / 1440) * 100, 25);
    const second = scale.getInstantAtPosition((105 / 1440) * 100, 75);
    expect(
      (second?.epochMilliseconds ?? 0) - (first?.epochMilliseconds ?? 0)
    ).toBe(30 * 60_000);
    expect(scale.getInstantAtPosition(100, 50)).toStrictEqual(scale.endUtc);
    expect(scale.getInstantAtPosition(-1, 50)).toBeNull();
    expect(scale.getInstantAtPosition(50, Number.NaN)).toBeNull();
  });

  it("uses calendar bounds for Cairo's repeated final hour", () => {
    const cairo = startOfDayInZone(
      utc("2026-10-29T12:00:00Z"),
      DateTime.zoneMakeNamedUnsafe("Africa/Cairo")
    );

    const scale = createCalendarScale(cairo, "week");
    const first = scale.getInstantAtPosition((1410 / 1440) * 100, 25);
    const second = scale.getInstantAtPosition((1410 / 1440) * 100, 75);
    expect(
      (second?.epochMilliseconds ?? 0) - (first?.epochMilliseconds ?? 0)
    ).toBe(60 * 60_000);
    expect(scale.getInstantAtPosition(100, 50)).toStrictEqual(
      utc("2026-10-29T22:00:00Z")
    );
  });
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

    const monday = createCalendarScale(day("2026-10-19T12:00:00Z"), "week");
    const tuesday = createCalendarScale(day("2026-10-20T12:00:00Z"), "week");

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

    const scale = createCalendarScale(day("2026-10-19T12:00:00Z"), "week");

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

    const scale = createCalendarScale(day("2026-10-25T12:00:00Z"), "week");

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
