import { describe, expect, it } from "@effect/vitest";
import { DateTime } from "effect";

import { startOfDayInZone } from "#lib/utils/date-time.ts";

import { getNewTimeEntryInterval } from "../../src/features/time-tracking/time-entry-editor/new-time-entry-interval.ts";

const utc = DateTime.makeUnsafe;

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const day = startOfDayInZone(utc("2026-10-19T12:00:00Z"), zone);

const interval = (start: string, stop: string) => ({
  startedAt: utc(start),
  stoppedAt: utc(stop),
});

describe("new time entry default", () => {
  it("fills the gap after today's last entry up to the next step after now", () => {
    expect(
      getNewTimeEntryInterval(day, utc("2026-10-19T13:07:00Z"), [
        interval("2026-10-19T09:00:00Z", "2026-10-19T11:30:00Z"),
        interval("2026-10-18T09:00:00Z", "2026-10-18T15:00:00Z"),
      ])
    ).toStrictEqual(interval("2026-10-19T11:30:00Z", "2026-10-19T13:15:00Z"));
  });

  it("covers the last hour on an empty today", () => {
    expect(
      getNewTimeEntryInterval(day, utc("2026-10-19T13:07:00Z"), [])
    ).toStrictEqual(interval("2026-10-19T12:15:00Z", "2026-10-19T13:15:00Z"));
  });

  it("starts at 09:00 local on an empty other day, and after the last entry otherwise", () => {
    const now = utc("2026-10-21T10:00:00Z");
    expect(getNewTimeEntryInterval(day, now, [])).toStrictEqual(
      interval("2026-10-19T07:00:00Z", "2026-10-19T08:00:00Z")
    );
    expect(
      getNewTimeEntryInterval(day, now, [
        interval("2026-10-19T08:00:00Z", "2026-10-19T10:45:00Z"),
      ])
    ).toStrictEqual(interval("2026-10-19T10:45:00Z", "2026-10-19T11:45:00Z"));
  });

  it("keeps one step inside the day when the day is already full", () => {
    expect(
      getNewTimeEntryInterval(day, utc("2026-10-21T10:00:00Z"), [
        interval("2026-10-19T08:00:00Z", "2026-10-19T22:00:00Z"),
      ])
    ).toStrictEqual(interval("2026-10-19T21:45:00Z", "2026-10-19T22:00:00Z"));
  });
});
