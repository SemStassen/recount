import { describe, expect, it } from "@effect/vitest";
import { DateTime, Duration, Schema } from "effect";

import {
  addCalendarDays,
  getOffsetTransitions,
  instantsEvery,
  isSameDayInZone,
  startOfDayInZone,
  zonedDayRange,
} from "./date-time.ts";

const amsterdamZone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const amsterdamDay = (iso: string) =>
  startOfDayInZone(DateTime.makeUnsafe(iso), amsterdamZone);

describe("calendar dates", () => {
  it.each([
    ["2026-03-29T12:00:00Z", 23],
    ["2026-10-25T12:00:00Z", 25],
  ])("adds a local date across %s, not 24 elapsed hours", (iso, hours) => {
    const day = amsterdamDay(iso);
    const nextDay = addCalendarDays(day, 1);

    expect(nextDay.epochMilliseconds - day.epochMilliseconds).toBe(
      Duration.toMillis(Duration.hours(hours))
    );
    expect(DateTime.toParts(nextDay)).toMatchObject({ hour: 0, minute: 0 });
    expect(nextDay.zone).toBe(day.zone);
  });

  it.each([
    [1, "2026-09-07T03:00:00Z"],
    [-1, "2026-09-05T04:00:00Z"],
    [7, "2026-09-13T03:00:00Z"],
    [-7, "2026-08-30T04:00:00Z"],
  ])("adds %i dates without carrying a skipped midnight", (days, expected) => {
    const day = startOfDayInZone(
      DateTime.makeUnsafe("2026-09-06T12:00:00Z"),
      DateTime.zoneMakeNamedUnsafe("America/Santiago")
    );

    expect(DateTime.toParts(day).hour).toBe(1);

    const targetDay = addCalendarDays(day, days);

    expect(targetDay.epochMilliseconds).toBe(
      DateTime.makeUnsafe(expected).epochMilliseconds
    );
    expect(DateTime.toParts(targetDay)).toMatchObject({ hour: 0, minute: 0 });
    expect(targetDay.zone).toBe(day.zone);
  });

  it("distinguishes today from the previous day", () => {
    const nowUtc = DateTime.makeUnsafe("2026-09-25T22:30:00Z");
    const today = amsterdamDay("2026-09-26T12:00:00Z");

    expect(isSameDayInZone(nowUtc, today, amsterdamZone)).toBeTruthy();
    expect(
      isSameDayInZone(nowUtc, DateTime.add(today, { days: -1 }), amsterdamZone)
    ).toBeFalsy();
  });

  it("compares days in the chosen zone", () => {
    const lateUtc = DateTime.makeUnsafe("2026-09-25T22:30:00Z");
    const nextDayUtc = DateTime.makeUnsafe("2026-09-26T10:00:00Z");

    expect(isSameDayInZone(lateUtc, nextDayUtc, amsterdamZone)).toBeTruthy();
    expect(
      isSameDayInZone(lateUtc, nextDayUtc, DateTime.zoneMakeNamedUnsafe("UTC"))
    ).toBeFalsy();
  });

  it.each([
    ["2026-03-29T12:00:00Z", 92, 0],
    ["2026-10-25T12:00:00Z", 100, 8],
  ])(
    "generates every instant within the local day on %s",
    (iso, expectedSlots, repeatedHourSlots) => {
      const startZoned = DateTime.startOf(amsterdamDay(iso), "day");
      const endZoned = DateTime.endOf(amsterdamDay(iso), "day");

      const slots = instantsEvery(startZoned, endZoned, Duration.minutes(15));

      expect(slots).toHaveLength(expectedSlots);
      expect(slots[0]?.epochMilliseconds).toBe(startZoned.epochMilliseconds);
      const lastSlot = slots.at(-1);

      expect(lastSlot && DateTime.toParts(lastSlot)).toMatchObject({
        hour: 23,
        minute: 45,
      });

      const twoOClockSlots = slots.filter(
        (slot) => DateTime.toParts(slot).hour === 2
      );

      expect(twoOClockSlots).toHaveLength(repeatedHourSlots);

      expect(new Set(twoOClockSlots.map(DateTime.zonedOffsetIso)).size).toBe(
        repeatedHourSlots > 0 ? 2 : 0
      );
    }
  );

  it("finds the one offset change inside a fall-back day", () => {
    const transitions = getOffsetTransitions(
      zonedDayRange(amsterdamDay("2026-10-25T12:00:00Z")),
      amsterdamZone
    );

    expect(transitions.map(({ atUtc }) => atUtc)).toStrictEqual([
      DateTime.makeUnsafe("2026-10-25T01:00:00Z"),
    ]);
  });

  it("gives a change at local midnight to the day it starts", () => {
    const zone = DateTime.zoneMakeNamedUnsafe("America/Santiago");

    const day = startOfDayInZone(
      DateTime.makeUnsafe("2026-09-06T12:00:00Z"),
      zone
    );

    expect(
      getOffsetTransitions(zonedDayRange(addCalendarDays(day, -1)), zone)
    ).toStrictEqual([]);
    expect(
      getOffsetTransitions(zonedDayRange(day), zone).map(({ atUtc }) => atUtc)
    ).toStrictEqual([DateTime.makeUnsafe("2026-09-06T04:00:00Z")]);
  });

  it("includes the 24-hour stop choice without exceeding it", () => {
    const start = DateTime.makeUnsafe("2026-09-26T12:00:00Z");
    const end = DateTime.addDuration(start, Duration.hours(24));

    const slots = instantsEvery(
      DateTime.addDuration(start, Duration.minutes(15)),
      end,
      Duration.minutes(15)
    );

    expect(slots).toHaveLength(96);
    expect(slots.at(-1)?.epochMilliseconds).toBe(end.epochMilliseconds);
  });

  it.each([
    [
      "Africa/Cairo",
      "2026-10-29T12:00:00Z",
      "2026-10-28T21:00:00Z",
      "2026-10-29T22:00:00Z",
      100,
    ],
    [
      "America/Santiago",
      "2026-09-06T12:00:00Z",
      "2026-09-06T04:00:00Z",
      "2026-09-07T03:00:00Z",
      92,
    ],
  ])(
    "bounds the complete date in %s when midnight changes offset",
    (timeZone, iso, expectedStart, expectedNextStart, expectedSlots) => {
      const calendarDay = startOfDayInZone(
        DateTime.makeUnsafe(iso),
        DateTime.zoneMakeNamedUnsafe(timeZone)
      );

      expect(zonedDayRange(calendarDay)).toStrictEqual({
        start: DateTime.makeUnsafe(expectedStart),
        end: DateTime.makeUnsafe(expectedNextStart),
      });
      expect(
        instantsEvery(
          DateTime.startOf(calendarDay, "day"),
          DateTime.endOf(calendarDay, "day"),
          Duration.minutes(15)
        )
      ).toHaveLength(expectedSlots);
    }
  );
});

const InstantMillis = Schema.Int.check(
  Schema.isBetween({
    minimum: Date.UTC(2000, 0, 1),
    maximum: Date.UTC(2040, 0, 1),
  })
);

// Each zone has a different offset quirk: whole-hour DST, midnight skips,
// a half-hour DST shift, a 45-minute offset and no DST.
const TimeZoneName = Schema.Literals([
  "Europe/Amsterdam",
  "America/Santiago",
  "Africa/Cairo",
  "Australia/Lord_Howe",
  "Pacific/Chatham",
  "Asia/Kolkata",
]);

describe("calendar date properties", () => {
  it.prop(
    "bounds a year of local dates without gaps or overlaps",
    { millis: InstantMillis, timeZone: TimeZoneName },
    ({ millis, timeZone }) => {
      const zone = DateTime.zoneMakeNamedUnsafe(timeZone);
      let day = startOfDayInZone(DateTime.makeUnsafe(millis), zone);

      expect(day.epochMilliseconds).toBeLessThanOrEqual(millis);
      expect(zonedDayRange(day).end.epochMilliseconds).toBeGreaterThan(millis);

      // A year from any start day crosses every offset change of that year.
      for (let index = 0; index < 366; index += 1) {
        const nextDay = addCalendarDays(day, 1);
        const parts = DateTime.toParts(day);

        const expectedDate = new Date(
          Date.UTC(parts.year, parts.month - 1, parts.day + 1)
        );

        expect(DateTime.toParts(nextDay)).toMatchObject({
          year: expectedDate.getUTCFullYear(),
          month: expectedDate.getUTCMonth() + 1,
          day: expectedDate.getUTCDate(),
        });
        expect(zonedDayRange(day)).toStrictEqual({
          start: DateTime.toUtc(day),
          end: DateTime.toUtc(nextDay),
        });
        expect(addCalendarDays(nextDay, -1).epochMilliseconds).toBe(
          day.epochMilliseconds
        );

        day = nextDay;
      }
    },
    { timeout: 15_000, arbitrary: { runs: 20 } }
  );

  it.prop(
    "finds every offset change at its exact millisecond",
    {
      millis: InstantMillis,
      timeZone: TimeZoneName,
      days: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 })),
    },
    ({ millis, timeZone, days }) => {
      const zone = DateTime.zoneMakeNamedUnsafe(timeZone);
      const start = DateTime.makeUnsafe(millis);
      const end = DateTime.addDuration(start, Duration.days(days));

      const offsetAt = (instantMillis: number) =>
        DateTime.zonedOffset(
          DateTime.setZone(DateTime.makeUnsafe(instantMillis), zone)
        );

      const transitions = getOffsetTransitions({ start, end }, zone);

      expect(
        transitions.at(-1)?.offsetAfterMillis ?? offsetAt(millis - 1)
      ).toBe(offsetAt(end.epochMilliseconds - 1));

      for (const transition of transitions) {
        const atMillis = transition.atUtc.epochMilliseconds;

        expect(atMillis).toBeGreaterThanOrEqual(millis);
        expect(atMillis).toBeLessThan(end.epochMilliseconds);
        expect(offsetAt(atMillis - 1)).toBe(transition.offsetBeforeMillis);
        expect(offsetAt(atMillis)).toBe(transition.offsetAfterMillis);
      }
    },
    { timeout: 15_000 }
  );
});
