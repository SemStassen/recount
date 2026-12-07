import { Array, BigDecimal, Number, Schema } from "effect";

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

/**
 * Splits an amount into one part for each weight. Each part is the running total rounded down to the
 * currency, minus the running total before it, so the parts add up to the amount and each is within
 * one minor unit of its exact part.
 */
export function splitAmountByWeights(
  amount: BigDecimal.BigDecimal,
  weights: ReadonlyArray<number>,
  currency: CurrencyCode
): ReadonlyArray<BigDecimal.BigDecimal> {
  const totalWeight = Number.sumAll(weights);

  if (totalWeight <= 0) {
    return weights.map(() => BigDecimal.fromBigInt(0n));
  }

  const [, parts] = Array.mapAccum(
    weights,
    { weight: 0, allocated: BigDecimal.fromBigInt(0n) },
    (soFar, weight) => {
      const weightSoFar = soFar.weight + weight;

      // The last part takes the rest exactly, also when the amount is finer than the currency.
      const allocated =
        weightSoFar === totalWeight
          ? amount
          : BigDecimal.round(
              BigDecimal.divideUnsafe(
                BigDecimal.multiply(
                  amount,
                  BigDecimal.fromNumberUnsafe(weightSoFar)
                ),
                BigDecimal.fromNumberUnsafe(totalWeight)
              ),
              { scale: currencyMinorUnits(currency), mode: "floor" }
            );

      return [
        { weight: weightSoFar, allocated },
        BigDecimal.subtract(allocated, soFar.allocated),
      ];
    }
  );

  return parts;
}
