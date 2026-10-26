import type { DailyReviewSettings } from "@recount/app-ui/host";
import { DateTime } from "effect";

/**
 * If the app misses the reminder by more than this (the Mac slept, the app was closed), the
 * reminder waits for the next day.
 */
const LATE_LIMIT_MINUTES = 60;

/**
 * Whether the reminder fires at `now`. It must be on, on a workday (Monday to Friday), at or
 * shortly after its time, and not yet fired today.
 */
export function isReminderDue(
  reminder: DailyReviewSettings["reminder"],
  lastRemindedDayStart: number | null,
  now: DateTime.Zoned
) {
  const { weekDay, hour, minute } = DateTime.toParts(now);
  const minutesLate = hour * 60 + minute - reminder.minutesAfterMidnight;

  return (
    reminder.enabled &&
    weekDay !== 0 &&
    weekDay !== 6 &&
    minutesLate >= 0 &&
    minutesLate <= LATE_LIMIT_MINUTES &&
    DateTime.startOf(now, "day").epochMilliseconds !== lastRemindedDayStart
  );
}
