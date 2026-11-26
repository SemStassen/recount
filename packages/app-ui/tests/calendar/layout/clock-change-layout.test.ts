import { DateTime } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, it, vi } from "vite-plus/test";

import { calendarDayCountAtom } from "../../../src/atoms/device-settings.ts";
import { calendarScaleAtom } from "../../../src/features/time-entry/calendar-state.ts";
import {
  makeCalendarScale,
  getCalendarDays,
} from "../../../src/features/time-entry/calendar/layout/calendar-time-scale.ts";
import type { CalendarIntervalLayoutPiece } from "../../../src/features/time-entry/calendar/layout/layout-calendar-intervals.ts";
import { startOfDayInZone } from "../../../src/lib/date-time.ts";

vi.mock(import("../../../src/env.ts"), () => ({
  env: { VITE_BACKEND_URL: "http://localhost:3001" },
}));

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const day = (iso: string, timeZone = zone) =>
  startOfDayInZone(DateTime.makeUnsafe(iso), timeZone);

const entry = (id: string, start: string, stop: string) => ({
  id,
  interval: {
    start: DateTime.makeUnsafe(start),
    end: DateTime.makeUnsafe(stop),
  },
});

const elapsedMinutes = (pieces: ReadonlyArray<CalendarIntervalLayoutPiece>) =>
  pieces.reduce(
    (total, piece) =>
      total +
      (piece.range.end.epochMilliseconds -
        piece.range.start.epochMilliseconds) /
        60_000,
    0
  );

describe("clock-change calendar layout", () => {
  it.each([1, 7] as const)(
    "retains Cairo's final repeated hour in a %i-day view",
    (dayCount) => {
      const calendarDay = day(
        "2026-10-29T12:00:00Z",
        DateTime.zoneMakeNamedUnsafe("Africa/Cairo")
      );

      const scale = makeCalendarScale(calendarDay, dayCount);

      const pieces =
        scale
          .layout([
            entry("late", "2026-10-29T21:15:00Z", "2026-10-29T21:45:00Z"),
          ])
          .get("late") ?? [];

      expect(scale.totalScaleMinutes).toBe(dayCount === 1 ? 1500 : 1440);
      expect(elapsedMinutes(pieces)).toBe(30);
      expect(
        scale.clockChangeBands.flatMap((band) => band.offsets)
      ).toStrictEqual(["+03:00", "+02:00"]);
      expect(pieces[0]).toMatchObject({
        leftPercent: dayCount === 7 ? 50 : 0,
        widthPercent: dayCount === 7 ? 50 : 100,
      });
    }
  );

  it.each([1, 7] as const)(
    "uses a minimum visual duration for short entries in a %i-day view without changing their timestamps",
    (dayCount) => {
      const short = entry("a", "2026-10-26T09:00:00Z", "2026-10-26T09:05:00Z");

      const pieces =
        makeCalendarScale(day("2026-10-26T12:00:00Z"), dayCount)
          .layout([short])
          .get("a") ?? [];

      expect(elapsedMinutes(pieces)).toBe(20);
      expect(pieces[0]?.range.start).toStrictEqual(short.interval.start);
      expect(short.interval.end).toStrictEqual(
        DateTime.makeUnsafe("2026-10-26T09:05:00Z")
      );
    }
  );

  it.each([1, 7] as const)(
    "starts a day whose midnight is skipped at its first hour in a %i-day view",
    (dayCount) => {
      const scale = makeCalendarScale(
        day(
          "2026-09-06T12:00:00Z",
          DateTime.zoneMakeNamedUnsafe("America/Santiago")
        ),
        dayCount
      );

      const pieces =
        scale
          .layout([
            entry("first", "2026-09-06T04:00:00Z", "2026-09-06T05:00:00Z"),
          ])
          .get("first") ?? [];

      expect(
        scale.clockChangeBands.map(({ isSkipped, topPercent }) => ({
          isSkipped,
          topPercent,
        }))
      ).toStrictEqual(
        dayCount === 7 ? [{ isSkipped: true, topPercent: 0 }] : []
      );
      expect(pieces).toHaveLength(1);
      expect(elapsedMinutes(pieces)).toBe(60);
    }
  );

  it("splits the visual minimum around a skipped range rather than painting through it", () => {
    const pieces =
      makeCalendarScale(day("2026-03-29T12:00:00Z"), 7)
        .layout([entry("a", "2026-03-29T00:59:00Z", "2026-03-29T01:01:00Z")])
        .get("a") ?? [];

    expect(pieces).toHaveLength(2);
    expect(elapsedMinutes(pieces)).toBe(20);
    expect((pieces[0]?.topPercent ?? 0) * 14.4).toBeCloseTo(119);
    expect((pieces[0]?.heightPercent ?? 0) * 14.4).toBeCloseTo(1);
    expect((pieces[1]?.topPercent ?? 0) * 14.4).toBeCloseTo(180);
    expect((pieces[1]?.heightPercent ?? 0) * 14.4).toBeCloseTo(19);
  });

  it("accounts for visual minimums when separating overlapping cards", () => {
    const layouts = makeCalendarScale(day("2026-10-26T12:00:00Z"), 1).layout([
      entry("a", "2026-10-26T09:00:00Z", "2026-10-26T09:05:00Z"),
      entry("b", "2026-10-26T09:10:00Z", "2026-10-26T09:15:00Z"),
    ]);

    expect(layouts.get("a")?.[0]).toMatchObject({
      leftPercent: 0,
      widthPercent: 50,
    });
    expect(layouts.get("b")?.[0]).toMatchObject({
      leftPercent: 50,
      widthPercent: 50,
    });
  });

  it("clips the visual minimum at the end of the day", () => {
    const pieces =
      makeCalendarScale(day("2026-10-26T12:00:00Z"), 1)
        .layout([entry("a", "2026-10-26T22:59:00Z", "2026-10-26T22:59:00Z")])
        .get("a") ?? [];

    expect(elapsedMinutes(pieces)).toBe(1);
    expect(pieces[0]?.range.end).toStrictEqual(
      DateTime.makeUnsafe("2026-10-26T23:00:00Z")
    );
  });

  it("renders the backwards-looking 30-minute interval as two chronological pieces", () => {
    const pieces =
      makeCalendarScale(day("2026-10-25T12:00:00Z"), 7)
        .layout([entry("a", "2026-10-25T00:45:00Z", "2026-10-25T01:15:00Z")])
        .get("a") ?? [];

    expect(pieces).toHaveLength(2);
    expect(elapsedMinutes(pieces)).toBe(30);
    expect(
      pieces.map((piece) => [
        piece.leftPercent,
        piece.widthPercent,
        piece.offset,
      ])
    ).toStrictEqual([
      [0, 50, "+02:00"],
      [50, 50, "+01:00"],
    ]);
    expect(pieces.every((piece) => piece.heightPercent > 0)).toBeTruthy();
    expect(pieces[0]?.topPercent).toBeGreaterThan(pieces[1]?.topPercent ?? 0);
  });

  it("reserves both repeated-hour lanes even with entries in only one occurrence", () => {
    const calendarDay = day("2026-10-25T12:00:00Z");
    const first = entry("a", "2026-10-25T00:00:00Z", "2026-10-25T00:30:00Z");

    const overlapping = entry(
      "b",
      "2026-10-25T00:15:00Z",
      "2026-10-25T00:45:00Z"
    );

    const second = entry("c", "2026-10-25T01:00:00Z", "2026-10-25T01:30:00Z");

    const scale = makeCalendarScale(calendarDay, 7);
    const layouts = scale.layout([first, overlapping, second]);

    expect(layouts.get("a")?.[0]).toMatchObject({
      leftPercent: 0,
      widthPercent: 25,
    });
    expect(layouts.get("b")?.[0]).toMatchObject({
      leftPercent: 25,
      widthPercent: 25,
    });
    expect(layouts.get("c")?.[0]).toMatchObject({
      leftPercent: 50,
      widthPercent: 50,
    });
    expect(scale.layout([first]).get("a")?.[0]?.widthPercent).toBe(50);
    expect(scale.getInstantPosition(second.interval.start)).toStrictEqual({
      topPercent: (120 / 1440) * 100,
      leftPercent: 50,
      widthPercent: 50,
    });
  });

  it("splits spring-forward entries around the unavailable hour", () => {
    const calendarDay = day("2026-03-29T12:00:00Z");
    const scale = makeCalendarScale(calendarDay, 7);
    expect(
      scale.clockChangeBands.find((change) => change.isSkipped)
    ).toMatchObject({
      topPercent: (120 / 1440) * 100,
      heightPercent: (60 / 1440) * 100,
    });

    const pieces =
      scale
        .layout([entry("a", "2026-03-29T00:45:00Z", "2026-03-29T01:15:00Z")])
        .get("a") ?? [];

    expect(pieces).toHaveLength(2);
    expect(elapsedMinutes(pieces)).toBe(30);
    expect(pieces.map((piece) => piece.topPercent * 14.4)).toStrictEqual([
      105, 180,
    ]);
  });

  it.each([
    ["2026-03-29T12:00:00Z", 23],
    ["2026-10-25T12:00:00Z", 25],
    ["2026-10-26T12:00:00Z", 24],
  ])(
    "clips a spanning entry to the complete %s day without losing elapsed time",
    (iso, hours) => {
      const pieces =
        makeCalendarScale(day(iso), 7)
          .layout([entry("a", "2026-01-01T00:00:00Z", "2027-01-01T00:00:00Z")])
          .get("a") ?? [];

      expect(elapsedMinutes(pieces)).toBe(hours * 60);
      expect(pieces.every((piece) => piece.heightPercent > 0)).toBeTruthy();
    }
  );

  it("keeps ordinary clock rows aligned with transition-day columns", () => {
    const ordinary = makeCalendarScale(day("2026-10-24T12:00:00Z"), 7)
      .layout([entry("a", "2026-10-24T07:00:00Z", "2026-10-24T08:00:00Z")])
      .get("a");

    const transition = makeCalendarScale(day("2026-10-25T12:00:00Z"), 7)
      .layout([entry("a", "2026-10-25T08:00:00Z", "2026-10-25T09:00:00Z")])
      .get("a");

    expect(ordinary).toHaveLength(1);
    expect(ordinary?.[0]).toMatchObject({
      topPercent: 37.5,
      widthPercent: 100,
    });
    expect(transition?.[0]?.topPercent).toBe(ordinary?.[0]?.topPercent);
    expect(transition?.[0]?.heightPercent).toBe(ordinary?.[0]?.heightPercent);
  });

  it("handles Lord Howe's 30-minute repeated range", () => {
    const lordHowe = DateTime.zoneMakeNamedUnsafe("Australia/Lord_Howe");
    const calendarDay = day("2026-04-05T02:00:00Z", lordHowe);
    const scale = makeCalendarScale(calendarDay, 7);
    expect(scale.clockChangeBands).toMatchObject([
      {
        topPercent: (90 / 1440) * 100,
        heightPercent: (30 / 1440) * 100,
        offsets: ["+11:00", "+10:30"],
      },
    ]);

    const pieces =
      scale
        .layout([entry("a", "2026-04-04T14:45:00Z", "2026-04-04T15:15:00Z")])
        .get("a") ?? [];

    expect(pieces).toHaveLength(2);
    expect(elapsedMinutes(pieces)).toBe(30);
    expect(pieces.map((piece) => piece.offset)).toStrictEqual([
      "+11:00",
      "+10:30",
    ]);
  });

  it("keeps zero-duration entries and excludes entries outside the day", () => {
    const layouts = makeCalendarScale(day("2026-10-25T12:00:00Z"), 7).layout([
      entry("zero", "2026-10-25T01:00:00Z", "2026-10-25T01:00:00Z"),
      entry("midnight", "2026-10-24T22:00:00Z", "2026-10-24T22:00:00Z"),
      entry("next-midnight", "2026-10-25T23:00:00Z", "2026-10-25T23:00:00Z"),
      entry("outside", "2026-10-26T10:00:00Z", "2026-10-26T11:00:00Z"),
      entry("previous", "2026-10-24T21:59:00Z", "2026-10-24T22:00:00Z"),
    ]);

    expect(layouts.get("zero")).toHaveLength(1);
    expect(layouts.get("midnight")).toHaveLength(1);
    expect(layouts.has("next-midnight")).toBeFalsy();
    expect(layouts.get("zero")?.[0]).toMatchObject({
      heightPercent: (20 / 1440) * 100,
      leftPercent: 50,
    });
    expect(layouts.has("outside")).toBeFalsy();
    expect(layouts.has("previous")).toBeFalsy();
  });
});

describe("chronological day view", () => {
  it("draws a backward-crossing entry as one full-width 30-minute block", () => {
    const calendarDay = day("2026-10-25T12:00:00Z");

    const scale = makeCalendarScale(calendarDay, 1);

    const pieces =
      scale
        .layout([entry("a", "2026-10-25T00:45:00Z", "2026-10-25T01:15:00Z")])
        .get("a") ?? [];

    expect(pieces).toHaveLength(1);
    expect(pieces[0]).toMatchObject({
      topPercent: 11,
      heightPercent: 2,
      leftPercent: 0,
      widthPercent: 100,
    });
    expect(elapsedMinutes(pieces)).toBe(30);

    const ticks = scale.ticks.filter((tick) => tick.hour === 2);

    expect(ticks).toStrictEqual([
      { minute: 120, topPercent: 8, hour: 2, clockMinute: 0, offset: "+02:00" },
      {
        minute: 180,
        topPercent: 12,
        hour: 2,
        clockMinute: 0,
        offset: "+01:00",
      },
    ]);
    expect(scale.clockChangeBands).toMatchObject([
      { topPercent: 8, heightPercent: 4, offsets: ["+02:00"] },
      { topPercent: 12, heightPercent: 4, offsets: ["+01:00"] },
    ]);
    expect(
      scale.getInstantPosition(DateTime.makeUnsafe("2026-10-25T01:15:00Z"))
    ).toStrictEqual({ topPercent: 13, leftPercent: 0, widthPercent: 100 });
  });

  it("removes the skipped hour without splitting a spring-crossing entry", () => {
    const calendarDay = day("2026-03-29T12:00:00Z");

    const scale = makeCalendarScale(calendarDay, 1);

    const pieces =
      scale
        .layout([entry("a", "2026-03-29T00:45:00Z", "2026-03-29T01:15:00Z")])
        .get("a") ?? [];

    expect(pieces).toHaveLength(1);
    expect(elapsedMinutes(pieces)).toBe(30);
    expect(scale.clockChangeBands).toStrictEqual([]);
    expect(scale.ticks.some((tick) => tick.hour === 2)).toBe(false);
    expect(scale.ticks.find((tick) => tick.hour === 3)?.minute).toBe(120);
  });

  it.each([
    ["2026-03-29T12:00:00Z", 23],
    ["2026-10-25T12:00:00Z", 25],
    ["2026-10-26T12:00:00Z", 24],
  ])("fills the entire %s day with a spanning entry", (iso, hours) => {
    const calendarDay = day(iso);
    const scale = makeCalendarScale(calendarDay, 1);
    expect(scale.totalScaleMinutes).toBe(hours * 60);
    expect(makeCalendarScale(calendarDay, 7).totalScaleMinutes).toBe(1440);

    const pieces = scale
      .layout([entry("a", "2026-01-01T00:00:00Z", "2027-01-01T00:00:00Z")])
      .get("a");

    expect(pieces).toHaveLength(1);
    expect(pieces?.[0]).toMatchObject({ topPercent: 0, heightPercent: 100 });
  });

  it("retains half-hour transition boundaries on Lord Howe", () => {
    const calendarDay = day(
      "2026-04-05T02:00:00Z",
      DateTime.zoneMakeNamedUnsafe("Australia/Lord_Howe")
    );

    const scale = makeCalendarScale(calendarDay, 1);
    expect(scale.totalScaleMinutes).toBe(1470);
    expect(scale.ticks.filter((tick) => tick.offset !== null)).toMatchObject([
      { minute: 90, hour: 1, clockMinute: 30, offset: "+11:00" },
      { minute: 120, hour: 1, clockMinute: 30, offset: "+10:30" },
    ]);
  });

  it("uses a Monday-to-Sunday calendar week across the transition", () => {
    const calendarDay = day("2026-10-25T12:00:00Z");
    const days = getCalendarDays(calendarDay, 7, "monday");
    expect(days.map((date) => DateTime.toParts(date).day)).toStrictEqual([
      19, 20, 21, 22, 23, 24, 25,
    ]);
    expect(days.every((date) => DateTime.toParts(date).hour === 0)).toBe(true);
    expect(getCalendarDays(calendarDay, 1, "monday")).toHaveLength(1);
  });

  it("starts the week on the Workspace's chosen weekday", () => {
    const calendarDay = day("2026-10-25T12:00:00Z");
    const days = getCalendarDays(calendarDay, 7, "sunday");
    expect(days.map((date) => DateTime.toParts(date).day)).toStrictEqual([
      25, 26, 27, 28, 29, 30, 31,
    ]);
  });

  it("starts fewer than seven days at the focused day", () => {
    const days = getCalendarDays(day("2026-10-28T12:00:00Z"), 3, "monday");
    expect(days.map((date) => DateTime.toParts(date).day)).toStrictEqual([
      28, 29, 30,
    ]);
  });
});

describe("shared calendar scale", () => {
  it("shares equivalent days and rebuilds the projection when the day count changes", () => {
    const calendarDay = day("2026-10-25T12:00:00Z");
    const scaleAtom = calendarScaleAtom(calendarDay);
    expect(calendarScaleAtom(day("2026-10-25T12:00:00Z"))).toBe(scaleAtom);

    const registry = AtomRegistry.make();

    try {
      registry.set(calendarDayCountAtom, 1);
      registry.mount(scaleAtom);
      const dayScale = registry.get(scaleAtom);
      expect(registry.get(scaleAtom)).toBe(dayScale);
      expect(dayScale.totalScaleMinutes).toBe(1500);

      registry.set(calendarDayCountAtom, 7);
      const weekScale = registry.get(scaleAtom);
      expect(weekScale).not.toBe(dayScale);
      expect(weekScale.totalScaleMinutes).toBe(1440);
      expect(weekScale.clockChangeBands).toHaveLength(1);
    } finally {
      registry.dispose();
    }
  });
});

describe("calendar inverse projection", () => {
  it.each([1, 7] as const)(
    "round-trips instants through a %i-day layout on ordinary and transition days",
    (dayCount) => {
      for (const iso of [
        "2026-03-29T12:00:00Z",
        "2026-10-25T12:00:00Z",
        "2026-10-26T12:00:00Z",
      ]) {
        const scale = makeCalendarScale(day(iso), dayCount);

        for (
          let millis = scale.range.start.epochMilliseconds;
          millis < scale.range.end.epochMilliseconds;
          millis += 13 * 60_000
        ) {
          const position = scale.getInstantPosition(
            DateTime.makeUnsafe(millis)
          );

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
    const scale = makeCalendarScale(day("2026-10-25T12:00:00Z"), 7);
    expect(scale.getInstantAtPosition((135 / 1440) * 100, 25)).toStrictEqual(
      DateTime.makeUnsafe("2026-10-25T00:15:00Z")
    );
    expect(scale.getInstantAtPosition((135 / 1440) * 100, 75)).toStrictEqual(
      DateTime.makeUnsafe("2026-10-25T01:15:00Z")
    );
  });

  it("rejects a skipped clock time even when snapping could reach an available time", () => {
    const scale = makeCalendarScale(day("2026-03-29T12:00:00Z"), 7);
    expect(scale.getInstantAtPosition((179 / 1440) * 100, 50, 15)).toBeNull();
    expect(scale.getInstantAtPosition((180 / 1440) * 100, 50)).toStrictEqual(
      DateTime.makeUnsafe("2026-03-29T01:00:00Z")
    );
  });

  it("keeps rounding at the end of the first repeated occurrence on its boundary", () => {
    const scale = makeCalendarScale(day("2026-10-25T12:00:00Z"), 7);
    expect(
      scale.getInstantAtPosition((179 / 1440) * 100, 25, 15)
    ).toStrictEqual(DateTime.makeUnsafe("2026-10-25T01:00:00Z"));
    expect(
      scale.getInstantAtPosition((179 / 1440) * 100, 75, 15)
    ).toStrictEqual(DateTime.makeUnsafe("2026-10-25T02:00:00Z"));
  });

  it("handles a half-hour clock change and the exclusive day end", () => {
    const lordHowe = startOfDayInZone(
      DateTime.makeUnsafe("2026-04-05T12:00:00Z"),
      DateTime.zoneMakeNamedUnsafe("Australia/Lord_Howe")
    );

    const scale = makeCalendarScale(lordHowe, 7);
    const first = scale.getInstantAtPosition((105 / 1440) * 100, 25);
    const second = scale.getInstantAtPosition((105 / 1440) * 100, 75);
    expect(
      (second?.epochMilliseconds ?? 0) - (first?.epochMilliseconds ?? 0)
    ).toBe(30 * 60_000);
    expect(scale.getInstantAtPosition(100, 50)).toStrictEqual(scale.range.end);
    expect(scale.getInstantAtPosition(-1, 50)).toBeNull();
    expect(scale.getInstantAtPosition(50, Number.NaN)).toBeNull();
  });

  it("uses calendar bounds for Cairo's repeated final hour", () => {
    const cairo = startOfDayInZone(
      DateTime.makeUnsafe("2026-10-29T12:00:00Z"),
      DateTime.zoneMakeNamedUnsafe("Africa/Cairo")
    );

    const scale = makeCalendarScale(cairo, 7);
    const first = scale.getInstantAtPosition((1410 / 1440) * 100, 25);
    const second = scale.getInstantAtPosition((1410 / 1440) * 100, 75);
    expect(
      (second?.epochMilliseconds ?? 0) - (first?.epochMilliseconds ?? 0)
    ).toBe(60 * 60_000);
    expect(scale.getInstantAtPosition(100, 50)).toStrictEqual(
      DateTime.makeUnsafe("2026-10-29T22:00:00Z")
    );
  });
});
