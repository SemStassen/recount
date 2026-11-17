import { BigDecimal, Schema } from "effect";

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

export const MoneyAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(MoneyAmount)
);
