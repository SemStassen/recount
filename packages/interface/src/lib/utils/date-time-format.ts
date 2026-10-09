import { DateTime, Duration, Option } from "effect";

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

export function formatTimeWithMinutes(time: DateTime.Zoned) {
  return DateTime.format(time, {
    hour: "numeric",
    minute: "2-digit",
  }).toLowerCase();
}

export function formatDuration(
  start: DateTime.DateTime,
  end: DateTime.DateTime
) {
  const duration = Duration.millis(
    end.epochMilliseconds - start.epochMilliseconds
  );

  const parts = Duration.parts(duration);
  const { hours } = parts;
  const { minutes } = parts;

  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}min`;
  }

  if (hours > 0) {
    return `${hours}h`;
  }

  return `${minutes}min`;
}
