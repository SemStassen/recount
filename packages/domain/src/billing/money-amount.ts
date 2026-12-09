import { Array, BigDecimal, Number, Schema } from "effect";

import { currencyMinorUnits } from "./currency.ts";
import type { CurrencyCode } from "./currency.ts";

export const MoneyAmount = Schema.BigDecimal.check(
  Schema.isGreaterThanOrEqualToBigDecimal(BigDecimal.fromBigInt(0n)),
  // The app formats amounts as floats, which keep cents exact only below about 9 × 10^13.
  Schema.isLessThanBigDecimal(BigDecimal.fromBigInt(10_000_000_000_000n), {
    message: "Use an amount below 10,000,000,000,000",
  }),
  // As many as the amount fields take, so every stored amount shows in them.
  Schema.makeFilter(
    (amount: BigDecimal.BigDecimal) => BigDecimal.normalize(amount).scale <= 2,
    { message: "Use at most two decimals" }
  )
).pipe(Schema.brand("MoneyAmount"));

export type MoneyAmount = typeof MoneyAmount.Type;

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
