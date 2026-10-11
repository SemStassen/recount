import { DateTime, Duration } from "effect";

import { getOffsetTransitions, zonedDayBounds } from "#lib/utils/date-time.ts";

/** A development preset 15 minutes after the next matching offset transition. */
export function getNextOffsetTransitionPreset(
  now: DateTime.Zoned,
  direction: "forward" | "backward"
): DateTime.Zoned | null {
  if (DateTime.isTimeZoneOffset(now.zone)) {
    return null;
  }

  let day = DateTime.startOf(now, "day");

  for (let index = 0; index < 400; index += 1) {
    const { start, end } = zonedDayBounds(day);
    const beforeDay = DateTime.subtractDuration(start, Duration.millis(1));
    const nextDayStart = DateTime.addDuration(end, Duration.millis(1));

    if (
      DateTime.zonedOffset(beforeDay) !== DateTime.zonedOffset(nextDayStart)
    ) {
      const transition = getOffsetTransitions(beforeDay, nextDayStart).find(
        ({ atUtc, offsetBeforeMillis, offsetAfterMillis }) =>
          DateTime.isGreaterThanOrEqualTo(atUtc, now) &&
          (direction === "forward"
            ? offsetAfterMillis > offsetBeforeMillis
            : offsetAfterMillis < offsetBeforeMillis)
      );

      if (transition) {
        return DateTime.setZone(
          DateTime.addDuration(transition.atUtc, Duration.minutes(15)),
          now.zone
        );
      }
    }

    day = nextDayStart;
  }

  return null;
}
