import { BigDecimal, Schema } from "effect";

export const MoneyAmount = Schema.BigDecimal.check(
  Schema.isGreaterThanOrEqualToBigDecimal(BigDecimal.fromBigInt(0n)),
  // The app formats amounts as floats, which keep three decimals exact only below about 9 × 10^12.
  Schema.isLessThanBigDecimal(BigDecimal.fromBigInt(1_000_000_000_000n), {
    message: "Use an amount below 1,000,000,000,000",
  }),
  // The most decimals any currency has, such as KWD. Amounts round to the Workspace currency when priced.
  Schema.makeFilter(
    (amount: BigDecimal.BigDecimal) => BigDecimal.normalize(amount).scale <= 3,
    { message: "Use at most three decimals" }
  )
).pipe(Schema.brand("MoneyAmount"));

export type MoneyAmount = typeof MoneyAmount.Type;
