import { DateTime } from "effect";

import {
  CALENDAR_HOURS,
  getCalendarDayMetrics,
  getMinuteOfDayInZone,
} from "./calendar-time-scale.ts";

export interface CalendarIntervalLayout {
  top: string;
  height: string;
  left: string;
  width: string;
  startUtc: DateTime.Utc;
  endUtc: DateTime.Utc;
}

interface CalendarInterval<Id extends string> {
  readonly id: Id;
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
}

interface PositionedDayEntry<Id extends string> extends CalendarInterval<Id> {
  startUtc: DateTime.Utc;
  endUtc: DateTime.Utc;
  startMinute: number;
  endMinute: number;
}

interface OverlapCluster<T> {
  entries: Array<T>;
  endMinute: number;
}

function clipEntriesToDay<Id extends string>(
  entries: ReadonlyArray<CalendarInterval<Id>>,
  calendarDay: DateTime.Zoned
) {
  const { startZoned, endZoned } = getCalendarDayMetrics(calendarDay);

  return entries.map((entry): PositionedDayEntry<Id> => {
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
        ? CALENDAR_HOURS * 60
        : getMinuteOfDayInZone(endUtc, calendarDay),
    };
  });
}

function groupOverlappingEntries<Id extends string>(
  entries: Array<PositionedDayEntry<Id>>
): Array<OverlapCluster<PositionedDayEntry<Id>>> {
  // Lane placement follows visible wall-clock coordinates. During a fall-back
  // transition, the two occurrences of an hour share these rows.
  const sortedEntries = entries.toSorted(
    (a, b) => a.startMinute - b.startMinute
  );

  const clusters: Array<OverlapCluster<PositionedDayEntry<Id>>> = [];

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

function layoutOverlapCluster<Id extends string>(
  entries: Array<PositionedDayEntry<Id>>
) {
  const laneEnds: Array<number> = [];

  const assignments: Array<{ entry: PositionedDayEntry<Id>; lane: number }> =
    [];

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
  const minutesPerDay = CALENDAR_HOURS * 60;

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
      } satisfies CalendarIntervalLayout,
    };
  });
}

export function layoutCalendarIntervals<Id extends string>(
  entries: ReadonlyArray<CalendarInterval<Id>>,
  calendarDay: DateTime.Zoned
) {
  const clusters = groupOverlappingEntries(
    clipEntriesToDay(entries, calendarDay)
  );

  const layouts = new Map<Id, CalendarIntervalLayout>();

  for (const cluster of clusters) {
    for (const { id, layout } of layoutOverlapCluster(cluster.entries)) {
      layouts.set(id, layout);
    }
  }

  return layouts;
}
