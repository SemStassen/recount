import { BigDecimal, Schema } from "effect";

export const MoneyAmount = Schema.BigDecimal.check(
  Schema.isGreaterThanOrEqualToBigDecimal(BigDecimal.fromBigInt(0n)),
  // PostgreSQL stores amounts as numeric(15, 2): cents stay exact when Intl formats the amount as a float.
  Schema.isLessThanBigDecimal(BigDecimal.fromBigInt(10_000_000_000_000n), {
    message: "Use an amount below 10,000,000,000,000",
  }),
  Schema.makeFilter(
    (amount: BigDecimal.BigDecimal) => BigDecimal.normalize(amount).scale <= 2,
    { message: "Use at most two decimals" }
  )
).pipe(Schema.brand("MoneyAmount"));

export type MoneyAmount = typeof MoneyAmount.Type;
