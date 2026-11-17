import {
  HourlyRateAmountFromString,
  MoneyAmountFromString,
} from "@recount/domain/billing";
import { ProjectBudgetAmountFromString } from "@recount/domain/budget";
import { Schema, SchemaTransformation } from "effect";

const AmountText = Schema.Trim.check(
  Schema.isPattern(/^(?:\d+(?:\.\d+)?)?$/u, {
    message: "Enter an amount such as 85.50",
  })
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

export const MoneyAmountInput = AmountText.pipe(
  Schema.decodeTo(MoneyAmountFromString)
);
