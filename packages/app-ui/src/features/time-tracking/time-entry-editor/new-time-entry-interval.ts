import { DateTime, Duration } from "effect";

import { zonedDayBounds } from "#lib/utils/date-time.ts";

import type { TimeEntryInterval } from "../time-entry-interval.ts";

const STEP_MILLIS = Duration.toMillis(Duration.minutes(15));

const DEFAULT_LENGTH_MILLIS = Duration.toMillis(Duration.hours(1));

/** Where a day with no earlier entries starts its first suggested entry. */
const WORKDAY_START_HOURS = 9;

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
  entries: ReadonlyArray<TimeEntryInterval>
): TimeEntryInterval {
  const { start, end } = zonedDayBounds(day);
  const dayStart = start.epochMilliseconds;
  const dayEnd = end.epochMilliseconds + 1;

  const clamp = (millis: number) =>
    Math.max(dayStart, Math.min(dayEnd, millis));

  let lastStop = -Infinity;

  for (const { stoppedAt } of entries) {
    const millis = stoppedAt.epochMilliseconds;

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
    stopMillis = clamp(Math.ceil(nowMillis / STEP_MILLIS) * STEP_MILLIS);
    startMillis =
      hasEntry && lastStop < stopMillis
        ? lastStop
        : stopMillis - DEFAULT_LENGTH_MILLIS;
  } else {
    startMillis = hasEntry
      ? lastStop
      : DateTime.setParts(start, { hour: WORKDAY_START_HOURS })
          .epochMilliseconds;
    stopMillis = startMillis + DEFAULT_LENGTH_MILLIS;
  }

  startMillis = clamp(startMillis);
  stopMillis = clamp(stopMillis);

  // Keep at least one step. At the end of the day, take the step from before the stop.
  if (stopMillis - startMillis < STEP_MILLIS) {
    startMillis = Math.max(dayStart, stopMillis - STEP_MILLIS);
    stopMillis = startMillis + STEP_MILLIS;
  }

  return {
    startedAt: DateTime.makeUnsafe(startMillis),
    stoppedAt: DateTime.makeUnsafe(stopMillis),
  };
}
