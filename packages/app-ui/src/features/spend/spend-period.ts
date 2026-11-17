import type { Spend } from "@recount/domain/spend";
import { DateTime } from "effect";

import { addCalendarDays, startOfDayInZone } from "#lib/utils/date-time.ts";

const spendPeriodFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** The local days a Spend paid for, such as "Nov 1 – 30, 2026". */
export function formatSpendPeriod(
  { start, end }: Spend["period"],
  zone: DateTime.TimeZone
): string {
  const firstDay = startOfDayInZone(start, zone);
  const lastDay = addCalendarDays(startOfDayInZone(end, zone), -1);

  return spendPeriodFormat.formatRange(
    DateTime.toDate(firstDay),
    DateTime.toDate(lastDay)
  );
}
