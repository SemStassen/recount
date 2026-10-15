import { DateTime, Duration, Option } from "effect";

import { isAmbiguousLocalTime } from "./date-time.ts";

export function formatLocalDate(date: DateTime.DateTime) {
  return DateTime.formatLocal(date, { dateStyle: "medium" });
}

export function formatLocalDateTime(timestamp: string) {
  return DateTime.make(timestamp).pipe(
    Option.map((date) =>
      DateTime.formatLocal(date, {
        dateStyle: "medium",
        timeStyle: "short",
      }).replaceAll(/\b(?:AM|PM)\b/gu, (period) => period.toLowerCase())
    ),
    Option.getOrElse(() => timestamp)
  );
}

export function formatMinutes(minutes: number) {
  return `${minutes.toLocaleString(undefined, { maximumFractionDigits: 1 })} min`;
}

/** Formats a 24-hour clock hour without needing a date or time zone. */
export function formatHour(hour: number) {
  return `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
}

/** Compact display for a canonical ±HH:mm offset from DateTime.zonedOffsetIso. */
export function formatUtcOffset(offsetIso: string) {
  const hours = Number(offsetIso.slice(1, 3));
  const minutes = offsetIso.slice(4);

  return `UTC${offsetIso[0]}${hours}${minutes === "00" ? "" : `:${minutes}`}`;
}

export function formatTimeWithMinutesParts(time: DateTime.Zoned) {
  const clock = DateTime.format(time, {
    hour: "numeric",
    minute: "2-digit",
  }).toLowerCase();

  return {
    clock,
    offset: isAmbiguousLocalTime(time)
      ? formatUtcOffset(DateTime.zonedOffsetIso(time))
      : null,
  };
}

export function formatTimeWithMinutes(time: DateTime.Zoned) {
  const { clock, offset } = formatTimeWithMinutesParts(time);

  return offset === null ? clock : `${clock} ${offset}`;
}

export function formatDuration(
  start: DateTime.DateTime,
  end: DateTime.DateTime
) {
  const duration = Duration.millis(
    end.epochMilliseconds - start.epochMilliseconds
  );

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
