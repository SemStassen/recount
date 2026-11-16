import { BigDecimal, Schema } from "effect";

/** An ISO 4217 currency code, such as `EUR`. */
export const CurrencyCode = Schema.String.check(
  Schema.isPattern(/^[A-Z]{3}$/u)
).pipe(Schema.brand("CurrencyCode"));

export type CurrencyCode = typeof CurrencyCode.Type;

/** The decimals of the currency's minor unit: 2 for EUR, 0 for JPY. */
export function currencyMinorUnits(currency: CurrencyCode): number {
  return (
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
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

/** An amount of the Workspace currency. */
export const MoneyAmount = Schema.BigDecimal.check(
  Schema.isGreaterThanOrEqualToBigDecimal(BigDecimal.fromBigInt(0n)),
  // PostgreSQL stores amounts as numeric(12, 2).
  Schema.isLessThanBigDecimal(BigDecimal.fromBigInt(10_000_000_000n), {
    message: "Use an amount below 10,000,000,000",
  }),
  Schema.makeFilter(
    (amount: BigDecimal.BigDecimal) => BigDecimal.normalize(amount).scale <= 2,
    { message: "Use at most two decimals" }
  )
).pipe(Schema.brand("MoneyAmount"));

export type MoneyAmount = typeof MoneyAmount.Type;

export const MoneyAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(MoneyAmount)
);
