import type { Spend } from "@recount/domain/spend";
import { DateTime } from "effect";

import { addCalendarDays, startOfDayInZone } from "#lib/utils/date-time.ts";

/** The local days a Spend paid for, such as "1 Oct – 31 Oct 2026". */
export function formatSpendPeriod(
  { start, end }: Spend["period"],
  zone: DateTime.TimeZone
): string {
  const firstDay = startOfDayInZone(start, zone);
  const lastDay = addCalendarDays(startOfDayInZone(end, zone), -1);

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: DateTime.zoneToString(zone),
  }).formatRange(DateTime.toDate(firstDay), DateTime.toDate(lastDay));
}
