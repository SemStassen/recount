import { DateTime, Duration } from "effect";

export function formatTime(time: DateTime.Zoned) {
  return DateTime.format(time, { hour: "numeric", minute: "2-digit" });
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
