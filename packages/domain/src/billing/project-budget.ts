import { ProjectId } from "@recount/kernel";
import { BigDecimal, Schema } from "effect";

import { MoneyAmount } from "./currency.ts";

export const ProjectBudgetAmount = MoneyAmount.check(
  Schema.isGreaterThanBigDecimal(BigDecimal.fromBigInt(0n), {
    message: "Use an amount above 0",
  })
).pipe(Schema.brand("ProjectBudgetAmount"));

export type ProjectBudgetAmount = typeof ProjectBudgetAmount.Type;

export const ProjectBudgetAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(ProjectBudgetAmount)
);

export const ProjectBudget = Schema.Struct({
  projectId: ProjectId,
  amount: ProjectBudgetAmount,
});

export type ProjectBudget = typeof ProjectBudget.Type;
