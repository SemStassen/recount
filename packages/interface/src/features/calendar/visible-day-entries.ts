import type { CompletedTimeEntry } from "@recount/modules/time-tracking";
import { DateTime } from "effect";

import { getDayViewMetrics } from "./day-view-time.ts";

export function getVisibleDayEntries(
  entries: ReadonlyArray<CompletedTimeEntry>,
  calendarDay: DateTime.Zoned
) {
  const { startZoned, endZoned } = getDayViewMetrics(calendarDay);

  const visibleEntries = entries.filter(
    (entry) =>
      DateTime.isLessThanOrEqualTo(entry.startedAt, endZoned) &&
      DateTime.isGreaterThan(entry.stoppedAt, startZoned)
  );

  // The interface target does not include ES2023 Array#toSorted.
  for (let index = 1; index < visibleEntries.length; index += 1) {
    const entry = visibleEntries[index];

    if (!entry) {
      continue;
    }

    let destination = index;

    while (destination > 0) {
      const previous = visibleEntries[destination - 1];

      if (
        !previous ||
        previous.startedAt.epochMilliseconds <=
          entry.startedAt.epochMilliseconds
      ) {
        break;
      }

      visibleEntries[destination] = previous;
      destination -= 1;
    }

    visibleEntries[destination] = entry;
  }

  return visibleEntries;
}
