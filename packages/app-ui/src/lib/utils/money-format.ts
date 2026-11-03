import { currencyMinorUnits, roundToCurrency } from "@recount/domain/billing";
import type { CurrencyCode } from "@recount/domain/billing";
import { BigDecimal } from "effect";

export function makeMoneyFormat(currency: CurrencyCode) {
  const format = (amount: BigDecimal.BigDecimal) =>
    formatMoney(amount, currency);

  return {
    format,
    formatHourlyRate: (amount: BigDecimal.BigDecimal) => `${format(amount)}/h`,
    symbol: currencySymbol(currency),
  };
}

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

/** A plain amount such as `1234.50`, for files that other programs read. */
export function formatMoneyDecimal(
  amount: BigDecimal.BigDecimal,
  currency: CurrencyCode
): string {
  const digits = currencyMinorUnits(currency);

  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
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
