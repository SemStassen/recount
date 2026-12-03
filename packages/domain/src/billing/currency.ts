import { BigDecimal, Schema } from "effect";

/** An ISO 4217 currency code, such as `EUR`. */
export const CurrencyCode = Schema.String.check(
  Schema.isPattern(/^[A-Z]{3}$/u)
).pipe(Schema.brand("CurrencyCode"));

export type CurrencyCode = typeof CurrencyCode.Type;

const minorUnitsByCurrency = new Map<CurrencyCode, number>();

/** The decimals of the currency's minor unit: 2 for EUR, 0 for JPY. */
export function currencyMinorUnits(currency: CurrencyCode): number {
  const existing = minorUnitsByCurrency.get(currency);

  if (existing !== undefined) {
    return existing;
  }

  const minorUnits =
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;

  minorUnitsByCurrency.set(currency, minorUnits);

  return minorUnits;
}

/** Rounds to the currency's minor unit, halves away from zero, as invoices do. */
export function roundToCurrency(
  amount: BigDecimal.BigDecimal,
  currency: CurrencyCode
): BigDecimal.BigDecimal {
  return BigDecimal.round(amount, {
    scale: currencyMinorUnits(currency),
    mode: "half-from-zero",
  });
}
