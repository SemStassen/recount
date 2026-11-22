import { DateTime } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  clockTimesAfter,
  clockTimesOnDay,
  timesAfterDuration,
} from "#utils/time-text.ts";

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const amsterdamTime = (local: string) =>
  DateTime.makeZonedUnsafe(local, { timeZone: zone, adjustForTimeZone: true });

const clocks = (times: ReadonlyArray<DateTime.Zoned>) =>
  times.map((time) => DateTime.formatIsoZoned(time).slice(0, 16));

describe("clock times in typed text", () => {
  it.each([
    ["5", ["2026-10-26T05:00", "2026-10-26T17:00"]],
    ["50", ["2026-10-26T05:00", "2026-10-26T17:00"]],
    ["501", ["2026-10-26T05:01", "2026-10-26T17:01"]],
    ["53", ["2026-10-26T05:30", "2026-10-26T17:30"]],
    ["5:3", ["2026-10-26T05:30", "2026-10-26T17:30"]],
    ["12", ["2026-10-26T00:00", "2026-10-26T12:00"]],
    ["123", ["2026-10-26T01:23", "2026-10-26T13:23"]],
    ["170", ["2026-10-26T17:00"]],
    ["175", ["2026-10-26T17:50"]],
    ["230", ["2026-10-26T02:30", "2026-10-26T14:30"]],
    ["1234", ["2026-10-26T00:34", "2026-10-26T12:34"]],
    ["17", ["2026-10-26T17:00"]],
    ["0", ["2026-10-26T00:00"]],
    ["05", ["2026-10-26T05:00"]],
    ["0930", ["2026-10-26T09:30"]],
    ["5p", ["2026-10-26T17:00"]],
    ["5:12 PM", ["2026-10-26T17:12"]],
    ["12am", ["2026-10-26T00:00"]],
  ])("reads %j as its times on the day", (text, expected) => {
    expect(
      clocks(clockTimesOnDay(text, amsterdamTime("2026-10-26T00:00")))
    ).toStrictEqual(expected);
  });

  it.each(["", "abc", "99", "5:60", "13pm", "pm", "260", "1760", "90m", "5m"])(
    "finds no time in %j",
    (text) => {
      expect(
        clockTimesOnDay(text, amsterdamTime("2026-10-26T00:00"))
      ).toStrictEqual([]);
    }
  );

  it("takes the first occurrence after the given time", () => {
    expect(
      clocks(clockTimesAfter("1:20am", amsterdamTime("2026-10-26T22:00")))
    ).toStrictEqual(["2026-10-27T01:20"]);
  });

  it("skips the given time itself", () => {
    expect(
      clocks(clockTimesAfter("9am", amsterdamTime("2026-10-26T09:00")))
    ).toStrictEqual(["2026-10-27T09:00"]);
  });

  it("finds a time less than a minute after the given time", () => {
    expect(
      clocks(clockTimesAfter("9:01am", amsterdamTime("2026-10-26T09:00:30")))
    ).toStrictEqual(["2026-10-26T09:01"]);
  });

  it("offers both instants of a repeated local time", () => {
    expect(
      clockTimesOnDay("2:30am", amsterdamTime("2026-10-25T00:00")).map(
        DateTime.formatIso
      )
    ).toStrictEqual(["2026-10-25T00:30:00.000Z", "2026-10-25T01:30:00.000Z"]);
  });

  it("finds the second instant of a repeated local time after the first has passed", () => {
    const afterFirst = DateTime.makeZonedUnsafe("2026-10-25T00:45:00Z", {
      timeZone: zone,
    });

    expect(
      clockTimesAfter("2:30am", afterFirst).map(DateTime.formatIso)
    ).toStrictEqual(["2026-10-25T01:30:00.000Z"]);
  });

  it("finds no time for a skipped local time on the day", () => {
    expect(
      clockTimesOnDay("2:30am", amsterdamTime("2026-03-29T00:00"))
    ).toStrictEqual([]);
  });

  it("moves a skipped local time to the next day it occurs", () => {
    expect(
      clocks(clockTimesAfter("2:30am", amsterdamTime("2026-03-29T00:00")))
    ).toStrictEqual(["2026-03-30T02:30"]);
  });
});

describe("durations in typed text", () => {
  it.each([
    ["1h", "2026-10-26T10:00"],
    ["1 hour", "2026-10-26T10:00"],
    ["1h30", "2026-10-26T10:30"],
    ["1h 30m", "2026-10-26T10:30"],
    ["1.5h", "2026-10-26T10:30"],
    ["1,5 hours", "2026-10-26T10:30"],
    ["90m", "2026-10-26T10:30"],
    ["90 min", "2026-10-26T10:30"],
  ])("ends %j after the start", (text, expected) => {
    expect(
      clocks(timesAfterDuration(text, amsterdamTime("2026-10-26T09:00")))
    ).toStrictEqual([expected]);
  });

  it("counts elapsed time across a clock change", () => {
    expect(
      timesAfterDuration("2h", amsterdamTime("2026-10-25T00:30")).map(
        DateTime.formatIso
      )
    ).toStrictEqual(["2026-10-25T00:30:00.000Z"]);
  });

  it.each(["1", "0h", "0m", "h", "1x", "3000000000h", "99999m"])(
    "finds no time in %j",
    (text) => {
      expect(
        timesAfterDuration(text, amsterdamTime("2026-10-26T09:00"))
      ).toStrictEqual([]);
    }
  );
});
