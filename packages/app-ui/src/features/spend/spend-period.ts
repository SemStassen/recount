import type { Spend } from "@recount/domain/spend";
import { DateTime } from "effect";

export type SpendPeriodText = typeof Spend.fields.period.Encoded;

// A day has no zone, so it is drawn as UTC midnight both in pickers and in text.
const spendPeriodFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Such as "Nov 1 – 30, 2026". */
export function formatSpendPeriod({ firstDay, lastDay }: SpendPeriodText) {
  return spendPeriodFormat.formatRange(dayToDate(firstDay), dayToDate(lastDay));
}

export function dayToDate(day: string): Date {
  return DateTime.toDate(DateTime.makeUnsafe(day));
}

export function dateToDay(date: Date): string {
  return DateTime.formatIsoDateUtc(DateTime.makeUnsafe(date));
}
