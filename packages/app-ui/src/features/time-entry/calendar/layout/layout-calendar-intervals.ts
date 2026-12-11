import type * as TimeRange from "@recount/kernel/time-range";
import { DateTime } from "effect";

import type { CalendarRectangle } from "./calendar-geometry.ts";
import type {
  CalendarWallTimeOccurrence,
  CalendarWallTimeBand,
} from "./calendar-time-scale.ts";

export interface CalendarIntervalLayoutPiece extends CalendarRectangle {
  readonly range: TimeRange.TimeRange;
  readonly offset: string;
}

export interface CalendarInterval<Id extends string> {
  readonly id: Id;
  readonly interval: TimeRange.TimeRange;
}

interface OccurrenceClippedInterval<
  Id extends string,
> extends CalendarInterval<Id> {
  clipped: TimeRange.TimeRange;
  startMinute: number;
  endMinute: number;
}

interface OverlapCluster<T> {
  entries: Array<T>;
  endMinute: number;
}

function clipEntriesToOccurrence<Id extends string>(
  entries: ReadonlyArray<CalendarInterval<Id>>,
  occurrence: CalendarWallTimeOccurrence
): Array<OccurrenceClippedInterval<Id>> {
  return entries.flatMap((entry) => {
    const start = Math.max(
      entry.interval.start.epochMilliseconds,
      occurrence.range.start.epochMilliseconds
    );

    const end = Math.min(
      entry.interval.end.epochMilliseconds,
      occurrence.range.end.epochMilliseconds
    );

    // The scale already padded zero-duration entries. Touching edges do not overlap.
    if (end <= start) {
      return [];
    }

    return [
      {
        ...entry,
        clipped: {
          start: DateTime.makeUnsafe(start),
          end: DateTime.makeUnsafe(end),
        },
        startMinute:
          occurrence.startMinute +
          (start - occurrence.range.start.epochMilliseconds) / 60_000,
        endMinute:
          occurrence.startMinute +
          (end - occurrence.range.start.epochMilliseconds) / 60_000,
      },
    ];
  });
}

function groupOverlappingEntries<Id extends string>(
  entries: Array<OccurrenceClippedInterval<Id>>
): Array<OverlapCluster<OccurrenceClippedInterval<Id>>> {
  const sortedEntries = entries.toSorted(
    (a, b) => a.startMinute - b.startMinute
  );

  const clusters: Array<OverlapCluster<OccurrenceClippedInterval<Id>>> = [];

  for (const entry of sortedEntries) {
    const currentCluster = clusters.at(-1);

    if (!currentCluster || entry.startMinute >= currentCluster.endMinute) {
      clusters.push({
        entries: [entry],
        endMinute: entry.endMinute,
      });
      continue;
    }

    currentCluster.entries.push(entry);
    currentCluster.endMinute = Math.max(
      currentCluster.endMinute,
      entry.endMinute
    );
  }

  return clusters;
}

function layoutOverlapCluster<Id extends string>(
  entries: Array<OccurrenceClippedInterval<Id>>,
  occurrenceIndex: number,
  occurrenceCount: number,
  offset: string,
  totalScaleMinutes: number
) {
  const laneEnds: Array<number> = [];

  const assignments: Array<{
    entry: OccurrenceClippedInterval<Id>;
    lane: number;
  }> = [];

  for (const entry of entries) {
    const { startMinute, endMinute } = entry;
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

  return assignments.map(({ entry, lane }) => ({
    id: entry.id,
    layoutPiece: {
      topPercent: (entry.startMinute / totalScaleMinutes) * 100,
      heightPercent:
        ((entry.endMinute - entry.startMinute) / totalScaleMinutes) * 100,
      leftPercent:
        ((occurrenceIndex + lane / laneCount) / occurrenceCount) * 100,
      widthPercent: 100 / (laneCount * occurrenceCount),
      range: entry.clipped,
      offset,
    } satisfies CalendarIntervalLayoutPiece,
  }));
}

export function layoutCalendarIntervals<Id extends string>(
  entries: ReadonlyArray<CalendarInterval<Id>>,
  bands: ReadonlyArray<CalendarWallTimeBand>,
  totalScaleMinutes: number
) {
  const layoutPiecesByEntryId = new Map<
    Id,
    Array<CalendarIntervalLayoutPiece>
  >();

  for (const band of bands) {
    for (const [occurrenceIndex, occurrence] of band.occurrences.entries()) {
      const clusters = groupOverlappingEntries(
        clipEntriesToOccurrence(entries, occurrence)
      );

      for (const cluster of clusters) {
        for (const { id, layoutPiece } of layoutOverlapCluster(
          cluster.entries,
          occurrenceIndex,
          band.occurrences.length,
          occurrence.offset,
          totalScaleMinutes
        )) {
          const layoutPieces = layoutPiecesByEntryId.get(id) ?? [];
          layoutPieces.push(layoutPiece);
          layoutPiecesByEntryId.set(id, layoutPieces);
        }
      }
    }
  }

  return new Map<Id, Array<CalendarIntervalLayoutPiece>>(
    Array.from(layoutPiecesByEntryId, ([id, layoutPieces]) => [
      id,
      layoutPieces.toSorted(
        (a, b) =>
          a.range.start.epochMilliseconds - b.range.start.epochMilliseconds
      ),
    ])
  );
}
