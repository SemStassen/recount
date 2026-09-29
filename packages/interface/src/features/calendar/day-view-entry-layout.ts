import type { TimeEntryId } from "@recount/kernel";
import type { CompletedTimeEntry } from "@recount/modules/time-tracking";
import { DateTime } from "effect";

import {
  DAY_VIEW_HOURS,
  getDayViewMetrics,
  getMinuteOfDayInZone,
} from "./day-view-time.ts";

export interface DayViewEntryLayout {
  top: string;
  height: string;
  left: string;
  width: string;
  startUtc: DateTime.Utc;
  endUtc: DateTime.Utc;
}

interface PositionedDayEntry extends CompletedTimeEntry {
  startUtc: DateTime.Utc;
  endUtc: DateTime.Utc;
  startMinute: number;
  endMinute: number;
}

interface OverlapCluster<T> {
  entries: Array<T>;
  endMinute: number;
}

function sortByStartMinute(entries: Array<PositionedDayEntry>) {
  const sortedEntries = [...entries];

  // The interface target does not include ES2023 Array#toSorted.
  for (let index = 1; index < sortedEntries.length; index += 1) {
    const entry = sortedEntries[index];

    if (!entry) {
      continue;
    }

    let destination = index;

    while (destination > 0) {
      const previous = sortedEntries[destination - 1];

      if (!previous || previous.startMinute <= entry.startMinute) {
        break;
      }

      sortedEntries[destination] = previous;
      destination -= 1;
    }

    sortedEntries[destination] = entry;
  }

  return sortedEntries;
}

function clipEntriesToDay(
  entries: ReadonlyArray<CompletedTimeEntry>,
  calendarDay: DateTime.Zoned
) {
  const { startZoned, endZoned } = getDayViewMetrics(calendarDay);

  return entries.map((entry): PositionedDayEntry => {
    const startsBeforeDay = DateTime.isLessThan(entry.startedAt, startZoned);

    const endsAtOrAfterDay = DateTime.isGreaterThanOrEqualTo(
      entry.stoppedAt,
      endZoned
    );

    const startUtc = startsBeforeDay
      ? DateTime.toUtc(startZoned)
      : entry.startedAt;

    const endUtc = endsAtOrAfterDay
      ? DateTime.toUtc(endZoned)
      : entry.stoppedAt;

    return {
      ...entry,
      startUtc,
      endUtc,
      startMinute: startsBeforeDay
        ? 0
        : getMinuteOfDayInZone(startUtc, calendarDay),
      endMinute: endsAtOrAfterDay
        ? DAY_VIEW_HOURS * 60
        : getMinuteOfDayInZone(endUtc, calendarDay),
    };
  });
}

function groupOverlappingEntries(
  entries: Array<PositionedDayEntry>
): Array<OverlapCluster<PositionedDayEntry>> {
  // Lane placement follows visible wall-clock coordinates. During a fall-back
  // transition, the two occurrences of an hour share these rows.
  const sortedEntries = sortByStartMinute(entries);

  const clusters: Array<OverlapCluster<PositionedDayEntry>> = [];

  for (const entry of sortedEntries) {
    const currentCluster = clusters.at(-1);

    if (!currentCluster || entry.startMinute >= currentCluster.endMinute) {
      clusters.push({
        entries: [entry],
        endMinute: Math.max(entry.startMinute, entry.endMinute),
      });
      continue;
    }

    currentCluster.entries.push(entry);
    currentCluster.endMinute = Math.max(
      currentCluster.endMinute,
      entry.startMinute,
      entry.endMinute
    );
  }

  return clusters;
}

function layoutOverlapCluster(entries: Array<PositionedDayEntry>) {
  const laneEnds: Array<number> = [];
  const assignments: Array<{ entry: PositionedDayEntry; lane: number }> = [];

  for (const entry of entries) {
    const { startMinute } = entry;
    const endMinute = Math.max(startMinute, entry.endMinute);
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= startMinute);

    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(endMinute);
    } else {
      laneEnds[lane] = endMinute;
    }

    assignments.push({ entry, lane });
  }

  const laneCount = Math.max(1, laneEnds.length);
  const minutesPerDay = DAY_VIEW_HOURS * 60;

  return assignments.map(({ entry, lane }) => {
    const top = `${(entry.startMinute / minutesPerDay) * 100}%`;

    return {
      id: entry.id,
      layout: {
        top,
        height: `${((Math.max(entry.startMinute, entry.endMinute) - entry.startMinute) / minutesPerDay) * 100}%`,
        left: `${(lane / laneCount) * 100}%`,
        width: `${100 / laneCount}%`,
        startUtc: entry.startUtc,
        endUtc: entry.endUtc,
      } satisfies DayViewEntryLayout,
    };
  });
}

export function layoutDayViewEntries(
  entries: ReadonlyArray<CompletedTimeEntry>,
  calendarDay: DateTime.Zoned
) {
  const clusters = groupOverlappingEntries(
    clipEntriesToDay(entries, calendarDay)
  );

  const layouts = new Map<TimeEntryId, DayViewEntryLayout>();

  for (const cluster of clusters) {
    for (const { id, layout } of layoutOverlapCluster(cluster.entries)) {
      layouts.set(id, layout);
    }
  }

  return layouts;
}
