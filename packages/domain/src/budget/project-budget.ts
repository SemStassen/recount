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

export const ProjectBudget = Schema.TaggedUnion({
  Fixed: {
    projectId: ProjectId,
    amount: ProjectBudgetAmount,
  },
  MonthlyRetainer: {
    projectId: ProjectId,
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth,
  },
}).annotate({ identifier: "ProjectBudget" });

export type ProjectBudget = typeof ProjectBudget.Type;

export const ProjectBudgetSpec = Schema.TaggedUnion({
  Fixed: {
    amount: ProjectBudgetAmount,
  },
  MonthlyRetainer: {
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth,
  },
});

export type ProjectBudgetSpec = typeof ProjectBudgetSpec.Type;
