import { unionActiveDuration } from "@recount/app-ui/host";
import type { TimeRange } from "@recount/kernel";
import { DateTime, Duration } from "effect";

const maxEventGapMillis = Duration.toMillis(Duration.minutes(5));
const singleTurnFloorMillis = Duration.toMillis(Duration.minutes(1));

export interface SessionActivityTiming {
  readonly activeIntervals: ReadonlyArray<TimeRange>;
  readonly activeDuration: Duration.Duration;
}

export function computeSessionActivityTiming(
  timestamps: ReadonlyArray<DateTime.Utc>,
  bounds?: TimeRange
): SessionActivityTiming {
  const sorted = [...timestamps].toSorted(
    (left, right) => left.epochMilliseconds - right.epochMilliseconds
  );

  const [first, ...rest] = sorted;

  if (first === undefined) {
    return { activeIntervals: [], activeDuration: Duration.zero };
  }

  const intervals: Array<TimeRange> = [];
  let burstStart = first.epochMilliseconds;
  let burstEnd = burstStart;

  const pushBurst = (
    startMillis: number,
    endMillis: number,
    nextMillis: number | null
  ) => {
    const rawEnd = Math.max(endMillis, startMillis + singleTurnFloorMillis);

    const nextBoundedEnd =
      nextMillis === null ? rawEnd : Math.min(rawEnd, nextMillis);

    const clampedStart =
      bounds === undefined
        ? startMillis
        : Math.max(startMillis, bounds.start.epochMilliseconds);

    const clampedEnd =
      bounds === undefined
        ? nextBoundedEnd
        : Math.min(nextBoundedEnd, bounds.end.epochMilliseconds);

    if (clampedEnd >= clampedStart) {
      intervals.push({
        start: DateTime.makeUnsafe(clampedStart),
        end: DateTime.makeUnsafe(clampedEnd),
      });
    }
  };

  for (const timestamp of rest) {
    const millis = timestamp.epochMilliseconds;

    if (millis - burstEnd > maxEventGapMillis) {
      pushBurst(burstStart, burstEnd, millis);
      burstStart = millis;
    }

    burstEnd = millis;
  }

  pushBurst(burstStart, burstEnd, null);

  return {
    activeIntervals: intervals,
    activeDuration: unionActiveDuration(intervals),
  };
}
