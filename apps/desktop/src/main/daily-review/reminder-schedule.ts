import type { DailyReviewSettings } from "@recount/app-ui/host";
import { DateTime } from "effect";

/**
 * If the app misses the reminder by more than this (the Mac slept, the app was closed), the
 * reminder waits for the next day.
 */
const lateLimitMinutes = 60;

export function isReminderDue(
  reminder: DailyReviewSettings["reminder"],
  lastRemindedDayStart: DateTime.Utc | null,
  now: DateTime.Zoned
) {
  const { weekDay, hour, minute } = DateTime.toParts(now);
  const minutesLate = hour * 60 + minute - reminder.minutesAfterMidnight;

  return (
    reminder.enabled &&
    weekDay !== 0 &&
    weekDay !== 6 &&
    minutesLate >= 0 &&
    minutesLate <= lateLimitMinutes &&
    (lastRemindedDayStart === null ||
      !DateTime.Equivalence(DateTime.startOf(now, "day"), lastRemindedDayStart))
  );
}
