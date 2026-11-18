import { HourlyRateAmountFromString } from "@recount/domain/billing";
import { ProjectBudgetAmountFromString } from "@recount/domain/budget";
import { SpendAmountFromString } from "@recount/domain/spend";
import { Schema, SchemaTransformation } from "effect";

// A dot or a comma with at most 2 decimals, so "1.000" or "1,000" is refused instead of read as 1.
const AmountText = Schema.Trim.check(
  Schema.isPattern(/^(?:\d+(?:[.,]\d{1,2})?)?$/u, {
    message: "Enter an amount such as 85.50",
  })
).pipe(
  Schema.decodeTo(
    Schema.String,
    SchemaTransformation.transform({
      decode: (amount) => amount.replace(",", "."),
      encode: (amount) => amount,
    })
  )
);

const EmptyAsNull = Schema.Literal("").pipe(
  Schema.decodeTo(
    Schema.Null,
    SchemaTransformation.transform({
      decode: () => null,
      encode: () => "" as const,
    })
  )
);

export const HourlyRateInput = AmountText.pipe(
  Schema.decodeTo(Schema.Union([EmptyAsNull, HourlyRateAmountFromString]))
);

export const ProjectBudgetInput = AmountText.pipe(
  Schema.decodeTo(Schema.Union([EmptyAsNull, ProjectBudgetAmountFromString]))
);

export const SpendAmountInput = AmountText.pipe(
  Schema.decodeTo(SpendAmountFromString)
);
