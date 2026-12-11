import type { ClockFormat } from "@recount/kernel";
import type * as CalendarDate from "@recount/kernel/calendar-date";
import type * as CalendarMonth from "@recount/kernel/calendar-month";
import { DateTime, Duration } from "effect";

import { dayToUtcDate } from "./date-time.ts";

/** Whether another instant in this zone has the same local date and clock time. */
function isAmbiguousLocalTime(time: DateTime.Zoned): boolean {
  const parts = DateTime.toParts(time);
  const options = { timeZone: time.zone, adjustForTimeZone: true };

  const earlier = DateTime.makeZonedUnsafe(parts, {
    ...options,
    disambiguation: "earlier",
  });

  const later = DateTime.makeZonedUnsafe(parts, {
    ...options,
    disambiguation: "later",
  });

  return earlier.epochMilliseconds !== later.epochMilliseconds;
}

export function formatUtcOffset(offsetIso: string) {
  const hours = Number(offsetIso.slice(1, 3));
  const minutes = offsetIso.slice(4);

  return `UTC${offsetIso[0]}${hours}${minutes === "00" ? "" : `:${minutes}`}`;
}

const hourCycles = {
  "12h": "h12",
  // h23 runs 0:00 to 23:59. h24 would show midnight as 24:00.
  "24h": "h23",
} as const satisfies Record<
  ClockFormat,
  Intl.DateTimeFormatOptions["hourCycle"]
>;

/** How the viewer reads clock times, like a locale for the clock. */
export interface TimeFormat {
  /** Adds the UTC offset when the clock time happens twice on that day. */
  readonly time: (time: DateTime.Zoned) => string;
  readonly timeParts: (time: DateTime.Zoned) => {
    readonly clock: string;
    readonly offset: string | null;
  };
  /** A clock time without a date or time zone. The 12-hour clock leaves out zero minutes. */
  readonly wallClock: (hour: number, minute: number) => string;
}

export function makeTimeFormat(clockFormat: ClockFormat): TimeFormat {
  const hourCycle = hourCycles[clockFormat];

  const timeParts = (time: DateTime.Zoned) => ({
    clock: DateTime.format(time, {
      hour: "numeric",
      minute: "2-digit",
      hourCycle,
    }).toLowerCase(),
    offset: isAmbiguousLocalTime(time)
      ? formatUtcOffset(DateTime.zonedOffsetIso(time))
      : null,
  });

  return {
    time: (time) => {
      const { clock, offset } = timeParts(time);

      return offset === null ? clock : `${clock} ${offset}`;
    },
    timeParts,
    wallClock: (hour, minute) => {
      const isWholeHourOn12hClock = clockFormat === "12h" && minute === 0;

      return DateTime.format(
        DateTime.makeUnsafe(Date.UTC(1970, 0, 1, hour, minute)),
        {
          hour: "numeric",
          minute: isWholeHourOn12hClock ? undefined : "2-digit",
          hourCycle,
          timeZone: "UTC",
        }
      ).toLowerCase();
    },
  };
}

export function formatDuration(duration: Duration.Duration) {
  const hours = Math.floor(Duration.toHours(duration));
  const { minutes } = Duration.parts(duration);

  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}min`;
  }

  if (hours > 0) {
    return `${hours}h`;
  }

  return `${minutes}min`;
}

/** Both days count. */
export interface DayRange {
  readonly firstDay: string;
  readonly lastDay: string;
}

const dayFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Such as "Jan 1, 2026". */
export function formatDay(day: CalendarDate.CalendarDate): string {
  return dayFormat.format(dayToUtcDate(day));
}

const dayRangeFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Such as "Nov 1 – 30, 2026". */
export function formatDayRange({ firstDay, lastDay }: DayRange) {
  return dayRangeFormat.formatRange(
    dayToUtcDate(firstDay),
    dayToUtcDate(lastDay)
  );
}

const longMonthYearFormat = new Intl.DateTimeFormat(undefined, {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatLongMonthYear(month: CalendarMonth.CalendarMonth) {
  return longMonthYearFormat.format(dayToUtcDate(`${month}-01`));
}

const dayMonthFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function formatMonthFirstDay(month: CalendarMonth.CalendarMonth) {
  return dayMonthFormat.format(dayToUtcDate(`${month}-01`));
}
