import type * as TimeRange from "@recount/kernel/time-range";
import { DateTime, Duration } from "effect";

import { zonedDayRange } from "#lib/date-time.ts";

import { timeEntryStep } from "../time-entry-step.ts";

const stepMillis = Duration.toMillis(timeEntryStep);

const defaultLengthMillis = Duration.toMillis(Duration.hours(1));

/** Where a day with no earlier entries starts its first suggested entry. */
const workdayStartHour = 9;

/**
 * The interval that New time entry opens with, in 15-minute steps. It fills the gap after
 * the day's last entry:
 * - Today, it ends at the current time.
 * - On other days, it lasts one hour.
 *
 * On a day without entries, it starts one hour before now (today) or at 09:00 (other days).
 */
export function getNewTimeEntryInterval(
  day: DateTime.Zoned,
  now: DateTime.Utc,
  entries: ReadonlyArray<TimeRange.TimeRange>
): TimeRange.TimeRange {
  const range = zonedDayRange(day);
  const dayStart = range.start.epochMilliseconds;
  const dayEnd = range.end.epochMilliseconds;

  const clamp = (millis: number) =>
    Math.max(dayStart, Math.min(dayEnd, millis));

  let lastStop = -Infinity;

  for (const entry of entries) {
    const millis = entry.end.epochMilliseconds;

    if (millis > dayStart && millis <= dayEnd && millis > lastStop) {
      lastStop = millis;
    }
  }

  const hasEntry = Number.isFinite(lastStop);
  const nowMillis = now.epochMilliseconds;
  const isToday = nowMillis >= dayStart && nowMillis < dayEnd;

  let startMillis: number;
  let stopMillis: number;

  if (isToday) {
    stopMillis = clamp(Math.ceil(nowMillis / stepMillis) * stepMillis);
    const canStartAtLastStop = hasEntry && lastStop < stopMillis;
    startMillis = canStartAtLastStop
      ? lastStop
      : stopMillis - defaultLengthMillis;
  } else {
    startMillis = hasEntry
      ? lastStop
      : DateTime.setParts(DateTime.startOf(day, "day"), {
          hour: workdayStartHour,
        }).epochMilliseconds;
    stopMillis = startMillis + defaultLengthMillis;
  }

  startMillis = clamp(startMillis);
  stopMillis = clamp(stopMillis);

  // Keep at least one step. At the end of the day, take the step from before the stop.
  if (stopMillis - startMillis < stepMillis) {
    startMillis = Math.max(dayStart, stopMillis - stepMillis);
    stopMillis = startMillis + stepMillis;
  }

  return {
    start: DateTime.makeUnsafe(startMillis),
    end: DateTime.makeUnsafe(stopMillis),
  };
}
