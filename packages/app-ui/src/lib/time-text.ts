import { DateTime, Duration, Option } from "effect";

/**
 * The times on the date of `day` that typed clock text stands for, in the zone of `day`. Without
 * am or pm, both are returned. Unfinished text reads as the earliest time it can still become. A
 * repeated local time returns both instants. A skipped local time returns none.
 *
 * @example "5" and "50" → 5:00 and 17:00, "53" → 5:30 and 17:30, "5p" and "17" → 17:00
 */
export function clockTimesOnDay(
  text: string,
  day: DateTime.Zoned
): Array<DateTime.Zoned> {
  return parseClockTimes(text).flatMap((clock) => clockOccurrences(day, clock));
}

/**
 * Like `clockTimesOnDay`, but each time at its first occurrence after `time`, which can be on a
 * later date.
 */
export function clockTimesAfter(
  text: string,
  time: DateTime.Zoned
): Array<DateTime.Zoned> {
  return parseClockTimes(text).flatMap((clock) => {
    for (let days = 0; days <= 2; days += 1) {
      const occurrences = clockOccurrences(
        DateTime.add(time, { days }),
        clock
      ).filter((occurrence) => DateTime.isGreaterThan(occurrence, time));

      if (occurrences.length > 0) {
        return occurrences;
      }
    }

    return [];
  });
}

/**
 * The time that a typed duration after `start` ends at. A duration needs a unit, so "1" stays a
 * clock time. Up to 999 hours or 9999 minutes, so the end stays a valid date.
 *
 * @example "1h", "1 hour", "1h30", "1.5h", "90m", "90 min"
 */
export function timesAfterDuration(
  text: string,
  start: DateTime.Zoned
): Array<DateTime.Zoned> {
  const groups =
    /^(?:(?<hours>\d{1,3}(?:[.,]\d+)?)h(?<hourMinutes>\d{1,2})?m?|(?<minutes>\d{1,4})m)$/u.exec(
      text
        .toLowerCase()
        .replaceAll(/\s+/gu, "")
        .replace(/(?:hours?|hrs?)/u, "h")
        .replace(/(?:minutes?|mins?)$/u, "m")
    )?.groups;

  if (groups === undefined) {
    return [];
  }

  const duration =
    groups.minutes === undefined
      ? Duration.sum(
          Duration.hours(Number(groups.hours?.replace(",", "."))),
          Duration.minutes(Number(groups.hourMinutes ?? "0"))
        )
      : Duration.minutes(Number(groups.minutes));

  return Duration.isGreaterThan(duration, Duration.zero)
    ? [DateTime.addDuration(start, duration)]
    : [];
}

/** The instants on the calendar date of `day` whose local time is `clock`: none, one, or two. */
function clockOccurrences(
  day: DateTime.Zoned,
  clock: ClockTime
): Array<DateTime.Zoned> {
  const { year, month, day: date } = DateTime.toParts(day);

  const instants = (["earlier", "later"] as const).flatMap((disambiguation) =>
    Option.toArray(
      DateTime.makeZoned(
        { year, month, day: date, hour: clock.hour, minute: clock.minute },
        { timeZone: day.zone, adjustForTimeZone: true, disambiguation }
      )
    )
  );

  return instants.filter((time, index) => {
    const { hour, minute } = DateTime.toParts(time);

    return (
      hour === clock.hour &&
      minute === clock.minute &&
      instants.findIndex((other) => DateTime.Equivalence(other, time)) === index
    );
  });
}

interface ClockTime {
  hour: number;
  minute: number;
}

function parseClockTimes(text: string): Array<ClockTime> {
  const groups =
    /^(?<clock>\d{1,2}(?::\d{0,2})?|\d{3,4})\s*(?:(?<meridiem>[ap])\.?m?\.?)?$/u.exec(
      text.trim().toLowerCase()
    )?.groups;

  if (groups?.clock === undefined) {
    return [];
  }

  const { hour, minute } = splitClock(groups.clock);
  const { meridiem } = groups;

  if (minute > 59) {
    return [];
  }

  if (meridiem !== undefined) {
    if (hour < 1 || hour > 12) {
      return [];
    }

    return [{ hour: (hour % 12) + (meridiem === "p" ? 12 : 0), minute }];
  }

  if (hour > 23) {
    return [];
  }

  // A leading zero reads as a 24-hour clock: "0930" is only 9:30 am.
  if (hour < 1 || hour > 12 || groups.clock.startsWith("0")) {
    return [{ hour, minute }];
  }

  return [
    { hour: hour % 12, minute },
    { hour: (hour % 12) + 12, minute },
  ];
}

/**
 * Reads unfinished input as the earliest time it can still become: "5:3" and "53" are 5:30, "50"
 * is 5:00. Two digits are an hour while they can be one, so "12" is 12:00. Three digits are a
 * one-digit hour with minutes while those minutes are valid, so "123" is 1:23 and "170" is 17:00.
 */
function splitClock(clock: string): ClockTime {
  if (clock.includes(":")) {
    const [hour = "", minute = ""] = clock.split(":");

    return { hour: Number(hour), minute: Number(minute.padEnd(2, "0")) };
  }

  if (clock.length <= 2 && Number(clock) <= 23) {
    return { hour: Number(clock), minute: 0 };
  }

  const hasTwoDigitHour =
    clock.length === 4 || (clock.length === 3 && Number(clock.slice(1)) > 59);

  const hourLength = hasTwoDigitHour ? 2 : 1;

  return {
    hour: Number(clock.slice(0, hourLength)),
    minute: Number(clock.slice(hourLength).padEnd(2, "0")),
  };
}
