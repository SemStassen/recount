import { DateTime, Duration } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  instantsEvery,
  isSameDayInZone,
  startOfDayInZone,
  zonedDayBounds,
} from "../../src/lib/utils/date-time.ts";

const amsterdamZone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const amsterdamDay = (iso: string) =>
  startOfDayInZone(DateTime.makeUnsafe(iso), amsterdamZone);

describe("calendar dates", () => {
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
      const { start: startZoned, end: endZoned } = zonedDayBounds(
        amsterdamDay(iso)
      );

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
});
