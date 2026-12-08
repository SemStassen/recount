import type { CalendarMonth, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { Budget, ProjectBudgetAmountFromString } from "#budget";
import type { ProjectBudget } from "#budget";

export interface ProjectBudgetFixtureInput {
  readonly projectId: ProjectId;
  readonly amount: string;
  readonly startMonth?: CalendarMonth;
}

/** A Project Budget from its amount as typed in a form, such as "12000". */
export const makeProjectBudgetFixture = ({
  projectId,
  amount,
  startMonth,
}: ProjectBudgetFixtureInput): ProjectBudget => {
  const projectBudgetAmount = Schema.decodeSync(ProjectBudgetAmountFromString)(
    amount
  );

  return {
    projectId,
    budget:
      startMonth === undefined
        ? Budget.cases.Fixed.make({
            amount: projectBudgetAmount,
          })
        : Budget.cases.MonthlyRetainer.make({
            amount: projectBudgetAmount,
            startMonth,
          }),
  };
};
