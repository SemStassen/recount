import type { CompletedTimeEntry } from "@recount/modules/time-tracking";
import { DateTime } from "effect";

import { getCalendarDayMetrics } from "./calendar-time-scale.ts";

export function getVisibleDayEntries(
  entries: ReadonlyArray<CompletedTimeEntry>,
  calendarDay: DateTime.Zoned
) {
  const { startZoned, endZoned } = getCalendarDayMetrics(calendarDay);

  const visibleEntries = entries.filter(
    (entry) =>
      DateTime.isLessThanOrEqualTo(entry.startedAt, endZoned) &&
      DateTime.isGreaterThan(entry.stoppedAt, startZoned)
  );

  return visibleEntries.toSorted(
    (a, b) => a.startedAt.epochMilliseconds - b.startedAt.epochMilliseconds
  );
}
