import type { HourlyRateAmount } from "@recount/domain/billing";
import { BigDecimal } from "effect";

export function isSameHourlyRate(
  a: HourlyRateAmount | null,
  b: HourlyRateAmount | null
) {
  return a === null || b === null ? a === b : BigDecimal.equals(a, b);
}
