import type { TimeEntry } from "@recount/domain/time-entry";
import type { Period } from "@recount/kernel";
import { DateTime, Duration } from "effect";

import { zonedDayBounds } from "#lib/utils/date-time.ts";

import { timeEntryStep } from "../time-entry-preview.ts";

const stepMillis = Duration.toMillis(timeEntryStep);

const defaultLengthMillis = Duration.toMillis(Duration.hours(1));

/** Where a day with no earlier entries starts its first suggested entry. */
const workdayStartHour = 9;

/**
 * The period that New time entry opens with, in 15-minute steps. It fills the gap after
 * the day's last entry:
 * - Today, it ends at the current time.
 * - On other days, it lasts one hour.
 *
 * On a day without entries, it starts one hour before now (today) or at 09:00 (other days).
 */
export function getNewTimeEntryPeriod(
  day: DateTime.Zoned,
  now: DateTime.Utc,
  entries: ReadonlyArray<Pick<TimeEntry, "period">>
): Period {
  const { start, end } = zonedDayBounds(day);
  const dayStart = start.epochMilliseconds;
  const dayEnd = end.epochMilliseconds + 1;

  const clamp = (millis: number) =>
    Math.max(dayStart, Math.min(dayEnd, millis));

  let lastStop = -Infinity;

  for (const { period } of entries) {
    const millis = period.end.epochMilliseconds;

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
      : DateTime.setParts(start, { hour: workdayStartHour }).epochMilliseconds;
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
