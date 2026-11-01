import { DateTime, Duration } from "effect";

/** Whether another instant in this zone has the same local date and clock time. */
function isAmbiguousLocalTime(time: DateTime.Zoned): boolean {
  const parts = DateTime.toParts(time);
  const options = { timeZone: time.zone, adjustForTimeZone: true };

  const earlier = DateTime.makeZonedUnsafe(parts, {
    ...options,
    disambiguation: "earlier",
  });

  const later = DateTime.makeZonedUnsafe(parts, {
    ...options,
    disambiguation: "later",
  });

  return earlier.epochMilliseconds !== later.epochMilliseconds;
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
