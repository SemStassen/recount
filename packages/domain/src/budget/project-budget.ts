import * as CalendarMonth from "@recount/kernel/calendar-month";
import { BigDecimal, Schema } from "effect";

import { MoneyAmount } from "#billing";

export const ProjectBudgetAmount = MoneyAmount.check(
  Schema.isGreaterThanBigDecimal(BigDecimal.fromBigInt(0n), {
    message: "Use an amount above 0",
  })
).pipe(Schema.brand("ProjectBudgetAmount"));

export type ProjectBudgetAmount = typeof ProjectBudgetAmount.Type;

export const ProjectBudgetAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(ProjectBudgetAmount)
);

export const ProjectBudget = Schema.TaggedUnion({
  Fixed: {
    amount: ProjectBudgetAmount,
  },
  MonthlyRetainer: {
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth.Schema,
  },
}).annotate({ identifier: "ProjectBudget" });

export type ProjectBudget = typeof ProjectBudget.Type;
