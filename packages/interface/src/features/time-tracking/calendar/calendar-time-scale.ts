import { DateTime } from "effect";

import { zonedDayBounds } from "#lib/utils/date-time.ts";

/** Fixed wall-clock scale; elapsed day bounds still account for DST. */
export const CALENDAR_HOURS = 24;

export const CALENDAR_MIN_HOUR_HEIGHT = 64;

export function getCalendarDayMetrics(day: DateTime.Zoned) {
  const { start: startZoned, end: endZoned } = zonedDayBounds(day);

  return {
    startZoned,
    endZoned,
    hours: CALENDAR_HOURS,
  };
}

export function getMinuteOfDayInZone(
  instantUtc: DateTime.Utc,
  calendarDay: DateTime.Zoned
) {
  const instantZoned = DateTime.setZone(instantUtc, calendarDay.zone);
  const parts = DateTime.toParts(instantZoned);

  return parts.hour * 60 + parts.minute + parts.second / 60;
}
