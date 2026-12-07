import type { CalendarMonth, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { ProjectBudget, ProjectBudgetAmountFromString } from "#budget";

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
  const decodedAmount = Schema.decodeSync(ProjectBudgetAmountFromString)(
    amount
  );

  if (startMonth !== undefined) {
    return ProjectBudget.cases.MonthlyRetainer.make({
      projectId,
      amount: decodedAmount,
      startMonth,
    });
  }

  return ProjectBudget.cases.Fixed.make({
    projectId,
    amount: decodedAmount,
  });
};
