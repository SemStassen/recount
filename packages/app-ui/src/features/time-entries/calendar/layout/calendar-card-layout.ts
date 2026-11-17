import type { Period } from "@recount/kernel";
import { DateTime } from "effect";

import type { CalendarRectangle } from "./calendar-geometry.ts";
import type {
  CalendarWallTimeOccurrence,
  CalendarWallTimeBand,
} from "./calendar-time-scale.ts";

export interface CalendarCardPiece extends CalendarRectangle {
  readonly startUtc: DateTime.Utc;
  readonly endUtc: DateTime.Utc;
  readonly offset: string;
}

export interface CalendarCard<Id extends string> {
  readonly id: Id;
  readonly period: Period;
}

interface OccurrenceClippedCard<Id extends string> extends CalendarCard<Id> {
  startUtc: DateTime.Utc;
  endUtc: DateTime.Utc;
  startMinute: number;
  endMinute: number;
}

interface OverlapCluster<T> {
  cards: Array<T>;
  endMinute: number;
}

function clipCardsToOccurrence<Id extends string>(
  cards: ReadonlyArray<CalendarCard<Id>>,
  occurrence: CalendarWallTimeOccurrence
): Array<OccurrenceClippedCard<Id>> {
  return cards.flatMap((card) => {
    const start = Math.max(
      card.period.start.epochMilliseconds,
      occurrence.startUtc.epochMilliseconds
    );

    const end = Math.min(
      card.period.end.epochMilliseconds,
      occurrence.endUtc.epochMilliseconds
    );

    // The scale already padded zero-duration cards. Touching edges do not overlap.
    if (end <= start) {
      return [];
    }

    return [
      {
        ...card,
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

function groupOverlappingCards<Id extends string>(
  cards: Array<OccurrenceClippedCard<Id>>
): Array<OverlapCluster<OccurrenceClippedCard<Id>>> {
  const sortedCards = cards.toSorted((a, b) => a.startMinute - b.startMinute);

  const clusters: Array<OverlapCluster<OccurrenceClippedCard<Id>>> = [];

  for (const card of sortedCards) {
    const currentCluster = clusters.at(-1);

    if (!currentCluster || card.startMinute >= currentCluster.endMinute) {
      clusters.push({
        cards: [card],
        endMinute: card.endMinute,
      });
      continue;
    }

    currentCluster.cards.push(card);
    currentCluster.endMinute = Math.max(
      currentCluster.endMinute,
      card.endMinute
    );
  }

  return clusters;
}

function layoutOverlapCluster<Id extends string>(
  cards: Array<OccurrenceClippedCard<Id>>,
  occurrenceIndex: number,
  occurrenceCount: number,
  offset: string,
  totalScaleMinutes: number
) {
  const laneEnds: Array<number> = [];

  const assignments: Array<{
    card: OccurrenceClippedCard<Id>;
    lane: number;
  }> = [];

  for (const card of cards) {
    const { startMinute, endMinute } = card;
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= startMinute);

    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(endMinute);
    } else {
      laneEnds[lane] = endMinute;
    }

    assignments.push({ card, lane });
  }

  const laneCount = Math.max(1, laneEnds.length);

  return assignments.map(({ card, lane }) => ({
    id: card.id,
    layoutPiece: {
      topPercent: (card.startMinute / totalScaleMinutes) * 100,
      heightPercent:
        ((card.endMinute - card.startMinute) / totalScaleMinutes) * 100,
      leftPercent:
        ((occurrenceIndex + lane / laneCount) / occurrenceCount) * 100,
      widthPercent: 100 / (laneCount * occurrenceCount),
      startUtc: card.startUtc,
      endUtc: card.endUtc,
      offset,
    } satisfies CalendarCardPiece,
  }));
}

export function layoutCalendarCards<Id extends string>(
  cards: ReadonlyArray<CalendarCard<Id>>,
  bands: ReadonlyArray<CalendarWallTimeBand>,
  totalScaleMinutes: number
) {
  const layoutPiecesByEntryId = new Map<Id, Array<CalendarCardPiece>>();

  for (const band of bands) {
    for (const [occurrenceIndex, occurrence] of band.occurrences.entries()) {
      const clusters = groupOverlappingCards(
        clipCardsToOccurrence(cards, occurrence)
      );

      for (const cluster of clusters) {
        for (const { id, layoutPiece } of layoutOverlapCluster(
          cluster.cards,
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

  return new Map<Id, Array<CalendarCardPiece>>(
    Array.from(layoutPiecesByEntryId, ([id, layoutPieces]) => [
      id,
      layoutPieces.toSorted(
        (a, b) => a.startUtc.epochMilliseconds - b.startUtc.epochMilliseconds
      ),
    ])
  );
}
