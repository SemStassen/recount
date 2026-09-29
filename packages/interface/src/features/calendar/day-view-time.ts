import { DateTime } from "effect";

import { zonedDayBounds } from "#lib/utils/date-time.ts";

export const DAY_VIEW_HOURS = 24;

export const DAY_VIEW_MIN_HOUR_HEIGHT = 64;

export function getDayViewMetrics(day: DateTime.Zoned) {
  const { start: startZoned, end: endZoned } = zonedDayBounds(day);

  return {
    startZoned,
    endZoned,
    hours: DAY_VIEW_HOURS,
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
