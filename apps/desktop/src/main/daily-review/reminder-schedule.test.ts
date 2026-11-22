import { describe, expect, it } from "@effect/vitest";
import { DateTime } from "effect";

import { isReminderDue } from "./reminder-schedule.ts";

const reminder = { enabled: true, minutesAfterMidnight: 17 * 60 + 30 };

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const amsterdamTime = (date: string, time: string) =>
  DateTime.makeZonedUnsafe(`${date}T${time}:00`, {
    timeZone: zone,
    adjustForTimeZone: true,
  });

const friday = (time: string) => amsterdamTime("2026-10-02", time);

describe("reminder schedule", () => {
  it("fires on a workday at or shortly after its time, once", () => {
    const today = DateTime.toUtc(DateTime.startOf(friday("12:00"), "day"));

    expect(isReminderDue(reminder, null, friday("17:29"))).toBe(false);
    expect(isReminderDue(reminder, null, friday("17:30"))).toBe(true);
    expect(isReminderDue(reminder, null, friday("18:30"))).toBe(true);
    expect(isReminderDue(reminder, null, friday("18:31"))).toBe(false);
    expect(isReminderDue(reminder, today, friday("17:45"))).toBe(false);
  });

  it("stays quiet when off or on weekends", () => {
    expect(
      isReminderDue({ ...reminder, enabled: false }, null, friday("17:30"))
    ).toBe(false);
    expect(
      isReminderDue(reminder, null, amsterdamTime("2026-10-03", "17:30"))
    ).toBe(false);
  });
});
