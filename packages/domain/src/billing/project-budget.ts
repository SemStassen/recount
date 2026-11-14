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

export const BudgetHealth = Schema.Literals([
  "onTrack",
  "nearlySpent",
  "overspent",
]);

export type BudgetHealth = typeof BudgetHealth.Type;

const nearlySpentShare = BigDecimal.fromStringUnsafe("0.8");

/** Nearly spent from 80% of the budget, overspent past all of it. */
export function budgetHealth(
  budget: ProjectBudgetAmount,
  spent: BigDecimal.BigDecimal
): BudgetHealth {
  if (BigDecimal.isGreaterThan(spent, budget)) {
    return "overspent";
  }

  if (
    BigDecimal.isGreaterThanOrEqualTo(
      spent,
      BigDecimal.multiply(budget, nearlySpentShare)
    )
  ) {
    return "nearlySpent";
  }

  return "onTrack";
}
