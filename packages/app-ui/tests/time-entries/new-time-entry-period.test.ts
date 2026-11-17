import { DateTime } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { startOfDayInZone } from "#lib/utils/date-time.ts";

import { getNewTimeEntryPeriod } from "../../src/features/time-entries/time-entry-editor/new-time-entry-period.ts";

const utc = DateTime.makeUnsafe;

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const day = startOfDayInZone(utc("2026-10-19T12:00:00Z"), zone);

const period = (start: string, end: string) => ({
  start: utc(start),
  end: utc(end),
});

const entry = (start: string, end: string) => ({ period: period(start, end) });

describe("new time entry default", () => {
  it("fills the gap after today's last entry up to the next step after now", () => {
    expect(
      getNewTimeEntryPeriod(day, utc("2026-10-19T13:07:00Z"), [
        entry("2026-10-19T09:00:00Z", "2026-10-19T11:30:00Z"),
        entry("2026-10-18T09:00:00Z", "2026-10-18T15:00:00Z"),
      ])
    ).toStrictEqual(period("2026-10-19T11:30:00Z", "2026-10-19T13:15:00Z"));
  });

  it("covers the last hour on an empty today", () => {
    expect(
      getNewTimeEntryPeriod(day, utc("2026-10-19T13:07:00Z"), [])
    ).toStrictEqual(period("2026-10-19T12:15:00Z", "2026-10-19T13:15:00Z"));
  });

  it("starts at 09:00 local on an empty other day, and after the last entry otherwise", () => {
    const now = utc("2026-10-21T10:00:00Z");
    expect(getNewTimeEntryPeriod(day, now, [])).toStrictEqual(
      period("2026-10-19T07:00:00Z", "2026-10-19T08:00:00Z")
    );
    expect(
      getNewTimeEntryPeriod(day, now, [
        entry("2026-10-19T08:00:00Z", "2026-10-19T10:45:00Z"),
      ])
    ).toStrictEqual(period("2026-10-19T10:45:00Z", "2026-10-19T11:45:00Z"));
  });

  it("keeps one step inside the day when the day is already full", () => {
    expect(
      getNewTimeEntryPeriod(day, utc("2026-10-21T10:00:00Z"), [
        entry("2026-10-19T08:00:00Z", "2026-10-19T22:00:00Z"),
      ])
    ).toStrictEqual(period("2026-10-19T21:45:00Z", "2026-10-19T22:00:00Z"));
  });
});
