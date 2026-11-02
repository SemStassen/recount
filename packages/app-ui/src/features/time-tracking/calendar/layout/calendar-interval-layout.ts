import { DateTime } from "effect";

import type { CalendarRectangle } from "./calendar-geometry.ts";
import type {
  CalendarWallTimeOccurrence,
  CalendarWallTimeBand,
} from "./calendar-time-scale.ts";

/** One chronological, projected piece of an interval, not its complete layout. */
export interface CalendarIntervalLayoutPiece extends CalendarRectangle {
  readonly startUtc: DateTime.Utc;
  readonly endUtc: DateTime.Utc;
  readonly offset: string;
}

export interface CalendarInterval<Id extends string> {
  readonly id: Id;
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
}

interface OccurrenceClippedInterval<
  Id extends string,
> extends CalendarInterval<Id> {
  startUtc: DateTime.Utc;
  endUtc: DateTime.Utc;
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
      entry.startedAt.epochMilliseconds,
      occurrence.startUtc.epochMilliseconds
    );

    const end = Math.min(
      entry.stoppedAt.epochMilliseconds,
      occurrence.endUtc.epochMilliseconds
    );

    // The scale already padded zero-duration entries. Touching edges do not overlap.
    if (end <= start) {
      return [];
    }

    return [
      {
        ...entry,
        startUtc: DateTime.makeUnsafe(start),
        endUtc: DateTime.makeUnsafe(end),
        startMinute:
          occurrence.startMinute +
          (start - occurrence.startUtc.epochMilliseconds) / 60_000,
        endMinute:
          occurrence.startMinute +
          (end - occurrence.startUtc.epochMilliseconds) / 60_000,
      },
    ];
  });
}

function groupOverlappingEntries<Id extends string>(
  entries: Array<OccurrenceClippedInterval<Id>>
): Array<OverlapCluster<OccurrenceClippedInterval<Id>>> {
  // Calculate collisions separately for each clock occurrence.
  const sortedEntries = entries.toSorted(
    (a, b) => a.startMinute - b.startMinute
  );

  const clusters: Array<OverlapCluster<OccurrenceClippedInterval<Id>>> = [];

  for (const entry of sortedEntries) {
    const currentCluster = clusters.at(-1);

    if (
      currentCluster == null ||
      entry.startMinute >= currentCluster.endMinute
    ) {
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
      startUtc: entry.startUtc,
      endUtc: entry.endUtc,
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
        (a, b) => a.startUtc.epochMilliseconds - b.startUtc.epochMilliseconds
      ),
    ])
  );
}
