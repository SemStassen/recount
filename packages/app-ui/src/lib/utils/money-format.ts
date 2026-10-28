import type { CurrencyCode } from "@recount/domain/billing";
import { BigDecimal } from "effect";

function minorUnitDigits(currency: CurrencyCode): number {
  return (
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

function roundedAmount(
  amount: BigDecimal.BigDecimal,
  currency: CurrencyCode
): number {
  // Round as a decimal first, so the float that Intl formats cannot change a shown digit.
  return BigDecimal.toNumberUnsafe(
    BigDecimal.round(amount, { scale: minorUnitDigits(currency) })
  );
}

export function formatMoney(
  amount: BigDecimal.BigDecimal,
  currency: CurrencyCode
): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(roundedAmount(amount, currency));
}

/** A plain amount such as `1234.50`, for files that other programs read. */
export function formatMoneyDecimal(
  amount: BigDecimal.BigDecimal,
  currency: CurrencyCode
): string {
  const digits = minorUnitDigits(currency);

  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  }).format(roundedAmount(amount, currency));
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
