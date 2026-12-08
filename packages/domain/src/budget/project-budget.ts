import { CalendarMonth, ProjectId } from "@recount/kernel";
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

export const Budget = Schema.TaggedUnion({
  Fixed: {
    amount: ProjectBudgetAmount,
  },
  MonthlyRetainer: {
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth,
  },
}).annotate({ identifier: "Budget" });

export type Budget = typeof Budget.Type;

export const ProjectBudget = Schema.Struct({
  projectId: ProjectId,
  budget: Budget,
}).annotate({ identifier: "ProjectBudget" });

export type ProjectBudget = typeof ProjectBudget.Type;
