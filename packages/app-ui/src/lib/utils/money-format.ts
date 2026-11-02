import { roundToCurrency } from "@recount/domain/billing";
import type { CurrencyCode } from "@recount/domain/billing";
import { BigDecimal } from "effect";

export function formatMoney(
  amount: BigDecimal.BigDecimal,
  currency: CurrencyCode
): string {
  // Round as a decimal first, so the float that Intl formats cannot change a shown digit.
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(BigDecimal.toNumberUnsafe(roundToCurrency(amount, currency)));
}

export function currencySymbol(currency: CurrencyCode): string {
  return (
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
    })
      .formatToParts(0)
      .find((part) => part.type === "currency")?.value ?? currency
  );
}
