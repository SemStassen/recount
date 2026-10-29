import type { ClockFormat } from "@recount/kernel";
import { DateTime, Duration } from "effect";

import { isAmbiguousLocalTime } from "./date-time.ts";

export function formatLocalDate(date: DateTime.DateTime) {
  return DateTime.formatLocal(date, { dateStyle: "medium" });
}

const hourCycles = {
  "12h": "h12",
  "24h": "h23",
} as const satisfies Record<
  ClockFormat,
  Intl.DateTimeFormatOptions["hourCycle"]
>;

/** Formats a wall-clock time without needing a date or time zone. The 12-hour clock leaves out zero minutes. */
export function formatWallClock(
  hour: number,
  minute: number,
  clockFormat: ClockFormat
) {
  return DateTime.format(
    DateTime.makeUnsafe(Date.UTC(1970, 0, 1, hour, minute)),
    {
      hour: "numeric",
      minute: clockFormat === "12h" && minute === 0 ? undefined : "2-digit",
      hourCycle: hourCycles[clockFormat],
      timeZone: "UTC",
    }
  ).toLowerCase();
}

/** Compact display for a canonical ±HH:mm offset from DateTime.zonedOffsetIso. */
export function formatUtcOffset(offsetIso: string) {
  const hours = Number(offsetIso.slice(1, 3));
  const minutes = offsetIso.slice(4);

  return `UTC${offsetIso[0]}${hours}${minutes === "00" ? "" : `:${minutes}`}`;
}

export function formatTimeWithMinutesParts(
  time: DateTime.Zoned,
  clockFormat: ClockFormat
) {
  const clock = DateTime.format(time, {
    hour: "numeric",
    minute: "2-digit",
    hourCycle: hourCycles[clockFormat],
  }).toLowerCase();

  return {
    clock,
    offset: isAmbiguousLocalTime(time)
      ? formatUtcOffset(DateTime.zonedOffsetIso(time))
      : null,
  };
}

export function formatTimeWithMinutes(
  time: DateTime.Zoned,
  clockFormat: ClockFormat
) {
  const { clock, offset } = formatTimeWithMinutesParts(time, clockFormat);

  return offset === null ? clock : `${clock} ${offset}`;
}

export function formatDuration(duration: Duration.Duration) {
  const hours = Math.floor(Duration.toHours(duration));
  const { minutes } = Duration.parts(duration);

  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}min`;
  }

  if (hours > 0) {
    return `${hours}h`;
  }

  return `${minutes}min`;
}
