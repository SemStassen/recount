import type { Weekday } from "@recount/kernel";
import { DateTime, Duration } from "effect";

import type { CalendarDayCount } from "#atoms/settings.ts";
import {
  addCalendarDays,
  weekdayIndex,
  getOffsetTransitions,
  zonedDayBounds,
} from "#lib/utils/date-time.ts";

import { layoutCalendarIntervals } from "./calendar-interval-layout.ts";
import type { CalendarInterval } from "./calendar-interval-layout.ts";

/** A single day follows elapsed time; several days share fixed wall-clock rows. */
const calendarHours = 24;

export const calendarMinHourHeight = 64;

/** Render short entries as 20 elapsed minutes; stored intervals stay unchanged. */
const calendarMinVisualDuration = Duration.minutes(20);

/** Seven days show the week of the focused day; fewer days start at the focused day. */
export function getCalendarDays(
  day: DateTime.Zoned,
  dayCount: CalendarDayCount,
  weekStartsOn: Weekday
) {
  const start =
    dayCount === 7
      ? DateTime.startOf(day, "week", {
          weekStartsOn: weekdayIndex[weekStartsOn],
        })
      : DateTime.startOf(day, "day");

  return Array.from({ length: dayCount }, (_, index) =>
    addCalendarDays(start, index)
  );
}

interface CalendarInstantPosition {
  readonly topPercent: number;
  readonly leftPercent: number;
  readonly widthPercent: number;
}

interface CalendarClockChangeBand {
  readonly key: number;
  readonly topPercent: number;
  readonly heightPercent: number;
  readonly isSkipped: boolean;
  readonly offsets: ReadonlyArray<string>;
}

/** One day's projection; all geometry uses numeric percentages, not CSS values. */
export function makeCalendarScale(
  day: DateTime.Zoned,
  dayCount: CalendarDayCount
) {
  const isMultiDay = dayCount > 1;
  const { start, end } = zonedDayBounds(day);
  const endUtc = DateTime.makeUnsafe(end.epochMilliseconds + 1);
  const bands = getCalendarWallTimeBands(day);

  const totalScaleMinutes = isMultiDay
    ? calendarHours * 60
    : (endUtc.epochMilliseconds - start.epochMilliseconds) / 60_000;

  const minutesToPercent = (minutes: number) =>
    (minutes / totalScaleMinutes) * 100;

  const getScaleMinute = (instant: DateTime.Utc) =>
    isMultiDay
      ? getMinuteOfDayInZone(instant, day)
      : (instant.epochMilliseconds - start.epochMilliseconds) / 60_000;

  const ticks = getCalendarTicks(bands, isMultiDay, getScaleMinute).map(
    (tick) => ({
      ...tick,
      topPercent: minutesToPercent(tick.minute),
    })
  );

  const clockChangeBands = bands.flatMap<CalendarClockChangeBand>((band) => {
    if (!isMultiDay) {
      return band.occurrences.length > 1
        ? band.occurrences.map((occurrence) => ({
            key: occurrence.startUtc.epochMilliseconds,
            topPercent: minutesToPercent(getScaleMinute(occurrence.startUtc)),
            heightPercent: minutesToPercent(
              (occurrence.endUtc.epochMilliseconds -
                occurrence.startUtc.epochMilliseconds) /
                60_000
            ),
            isSkipped: false,
            offsets: [occurrence.offset],
          }))
        : [];
    }

    return band.occurrences.length === 1
      ? []
      : [
          {
            key: band.startMinute,
            topPercent: minutesToPercent(band.startMinute),
            heightPercent: minutesToPercent(band.endMinute - band.startMinute),
            isSkipped: band.occurrences.length === 0,
            offsets: band.occurrences.map((occurrence) => occurrence.offset),
          },
        ];
  });

  const layoutBands: ReadonlyArray<CalendarWallTimeBand> = isMultiDay
    ? bands
    : [
        {
          startMinute: 0,
          endMinute: totalScaleMinutes,
          occurrences: [
            {
              startUtc: DateTime.toUtc(start),
              endUtc,
              startMinute: 0,
              endMinute: totalScaleMinutes,
              offset: DateTime.zonedOffsetIso(start),
            },
          ],
        },
      ];

  return {
    startUtc: DateTime.toUtc(start),
    endUtc,
    totalScaleMinutes,
    ticks,
    clockChangeBands,
    /** Inverse of this day's projection. Repeated clock rows use occurrence columns. */
    getInstantAtPosition(
      topPercent: number,
      leftPercent: number,
      stepMinutes = 0,
      rounding: "floor" | "nearest" = "nearest"
    ): DateTime.Utc | null {
      if (
        !Number.isFinite(topPercent) ||
        !Number.isFinite(leftPercent) ||
        topPercent < 0 ||
        topPercent > 100 ||
        leftPercent < 0 ||
        leftPercent > 100
      ) {
        return null;
      }

      const minute = (topPercent / 100) * totalScaleMinutes;

      const snap = (value: number) =>
        stepMinutes === 0
          ? value
          : (rounding === "floor"
              ? Math.floor(value / stepMinutes)
              : Math.round(value / stepMinutes)) * stepMinutes;

      if (!isMultiDay) {
        return DateTime.makeUnsafe(
          start.epochMilliseconds +
            Math.max(0, Math.min(totalScaleMinutes, snap(minute))) * 60_000
        );
      }

      if (topPercent === 100) {
        return endUtc;
      }

      const band = bands.find(
        (candidate) =>
          minute >= candidate.startMinute && minute < candidate.endMinute
      );

      if (band == null || band.occurrences.length === 0) {
        return null;
      }

      const occurrence =
        band.occurrences[
          Math.min(
            band.occurrences.length - 1,
            Math.floor((leftPercent / 100) * band.occurrences.length)
          )
        ];

      if (occurrence == null) {
        return null;
      }

      // Snap within the selected occurrence, including its exclusive end as a boundary.
      // Never turn a gap hit into an available time or switch to the other repeated hour.
      const snappedMinute = Math.max(
        band.startMinute,
        Math.min(band.endMinute, snap(minute))
      );

      return DateTime.makeUnsafe(
        occurrence.startUtc.epochMilliseconds +
          (snappedMinute - band.startMinute) * 60_000
      );
    },
    getInstantPosition(instant: DateTime.Utc): CalendarInstantPosition {
      const containsInstant = (occurrence: CalendarWallTimeOccurrence) =>
        DateTime.isGreaterThanOrEqualTo(instant, occurrence.startUtc) &&
        DateTime.isLessThan(instant, occurrence.endUtc);

      const occurrences = isMultiDay
        ? (bands.find((band) => band.occurrences.some(containsInstant))
            ?.occurrences ?? [])
        : [];

      const occurrenceIndex = Math.max(
        0,
        occurrences.findIndex(containsInstant)
      );

      const occurrenceCount = Math.max(1, occurrences.length);

      return {
        topPercent: minutesToPercent(getScaleMinute(instant)),
        leftPercent: (occurrenceIndex / occurrenceCount) * 100,
        widthPercent: 100 / occurrenceCount,
      };
    },
    layout<Id extends string>(intervals: ReadonlyArray<CalendarInterval<Id>>) {
      // Visual padding must not bring an interval from outside this day into view.
      const visualIntervals = intervals.flatMap((interval) => {
        const isVisible =
          DateTime.isLessThan(interval.startedAt, endUtc) &&
          (DateTime.isGreaterThan(interval.stoppedAt, start) ||
            DateTime.Equivalence(interval.startedAt, start));

        if (!isVisible) {
          return [];
        }

        return [
          {
            ...interval,
            stoppedAt: DateTime.max(
              interval.stoppedAt,
              DateTime.addDuration(
                interval.startedAt,
                calendarMinVisualDuration
              )
            ),
          },
        ];
      });

      return layoutCalendarIntervals(
        visualIntervals,
        layoutBands,
        totalScaleMinutes
      );
    },
  };
}

/** Clock-hour boundaries in chronological order, including non-hour offset changes. */
interface CalendarTick {
  readonly minute: number;
  readonly hour: number;
  readonly clockMinute: number;
  readonly offset: string | null;
}

function getCalendarTicks(
  bands: ReadonlyArray<CalendarWallTimeBand>,
  isMultiDay: boolean,
  getScaleMinute: (instant: DateTime.Utc) => number
): Array<CalendarTick> {
  if (isMultiDay) {
    return Array.from({ length: 23 }, (_, index) => ({
      minute: (index + 1) * 60,
      hour: index + 1,
      clockMinute: 0,
      offset: null,
    }));
  }

  const ticks = bands.flatMap((band) =>
    band.occurrences.flatMap((occurrence) => {
      const boundaries = new Set([occurrence.startMinute]);

      for (
        let minute = Math.ceil(occurrence.startMinute / 60) * 60;
        minute < occurrence.endMinute;
        minute += 60
      ) {
        boundaries.add(minute);
      }

      return [...boundaries].map((clockMinute) => ({
        minute: getScaleMinute(
          DateTime.makeUnsafe(
            occurrence.startUtc.epochMilliseconds +
              (clockMinute - occurrence.startMinute) * 60_000
          )
        ),
        hour: Math.floor(clockMinute / 60),
        clockMinute: clockMinute % 60,
        offset: band.occurrences.length > 1 ? occurrence.offset : null,
      }));
    })
  );

  return ticks
    .filter((tick) => tick.minute > 0)
    .toSorted((a, b) => a.minute - b.minute);
}

function getMinuteOfDayInZone(
  instantUtc: DateTime.Utc,
  calendarDay: DateTime.Zoned
) {
  const instantZoned = DateTime.setZone(instantUtc, calendarDay.zone);
  const parts = DateTime.toParts(instantZoned);

  return parts.hour * 60 + parts.minute + parts.second / 60;
}

export interface CalendarWallTimeOccurrence {
  readonly startUtc: DateTime.Utc;
  readonly endUtc: DateTime.Utc;
  readonly startMinute: number;
  readonly endMinute: number;
  readonly offset: string;
}

export interface CalendarWallTimeBand {
  readonly startMinute: number;
  readonly endMinute: number;
  /** No occurrences means a skipped clock range; two means a repeated range. */
  readonly occurrences: ReadonlyArray<CalendarWallTimeOccurrence>;
}

/** Project constant-offset periods onto shared clock rows, without losing either occurrence. */
function getCalendarWallTimeBands(
  day: DateTime.Zoned
): Array<CalendarWallTimeBand> {
  const { start: startZoned, end: endZoned } = zonedDayBounds(day);
  const dayStart = startZoned.epochMilliseconds;
  const dayEnd = endZoned.epochMilliseconds + 1;
  const parts = DateTime.toParts(startZoned);
  const localMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);

  const periods: Array<CalendarWallTimeOccurrence> = [];
  let periodStart = dayStart;
  let offset = DateTime.zonedOffset(startZoned);

  const addPeriod = (end: number) => {
    periods.push({
      startUtc: DateTime.makeUnsafe(periodStart),
      endUtc: DateTime.makeUnsafe(end),
      startMinute: (periodStart + offset - localMidnight) / 60_000,
      endMinute: (end + offset - localMidnight) / 60_000,
      offset: DateTime.zonedOffsetIso(
        DateTime.setZone(DateTime.makeUnsafe(periodStart), day.zone)
      ),
    });
  };

  for (const transition of getOffsetTransitions(startZoned, endZoned)) {
    addPeriod(transition.atUtc.epochMilliseconds);
    periodStart = transition.atUtc.epochMilliseconds;
    offset = transition.offsetAfterMillis;
  }

  addPeriod(dayEnd);

  const boundaries = [
    ...new Set([
      0,
      calendarHours * 60,
      ...periods.flatMap((period) => [period.startMinute, period.endMinute]),
    ]),
  ]
    .filter((minute) => minute >= 0 && minute <= calendarHours * 60)
    .toSorted((a, b) => a - b);

  return boundaries.slice(0, -1).map((startMinute, index) => {
    const endMinute = boundaries[index + 1] ?? calendarHours * 60;

    return {
      startMinute,
      endMinute,
      occurrences: periods.flatMap((period) => {
        if (period.startMinute > startMinute || period.endMinute < endMinute) {
          return [];
        }

        return [
          {
            ...period,
            startUtc: DateTime.makeUnsafe(
              period.startUtc.epochMilliseconds +
                (startMinute - period.startMinute) * 60_000
            ),
            endUtc: DateTime.makeUnsafe(
              period.startUtc.epochMilliseconds +
                (endMinute - period.startMinute) * 60_000
            ),
            startMinute,
            endMinute,
          },
        ];
      }),
    };
  });
}
