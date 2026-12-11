import type * as CalendarMonth from "@recount/kernel/calendar-month";
import { Schema } from "effect";

import { ProjectBudget, ProjectBudgetAmountFromString } from "#budget";

export interface ProjectBudgetFixtureInput {
  readonly amount: string;
  readonly startMonth?: CalendarMonth.CalendarMonth;
}

/** A Project Budget from its amount as typed in a form, such as "12000". */
export const makeProjectBudgetFixture = ({
  amount,
  startMonth,
}: ProjectBudgetFixtureInput): ProjectBudget => {
  const projectBudgetAmount = Schema.decodeSync(ProjectBudgetAmountFromString)(
    amount
  );

  return startMonth === undefined
    ? ProjectBudget.cases.Fixed.make({
        amount: projectBudgetAmount,
      })
    : ProjectBudget.cases.MonthlyRetainer.make({
        amount: projectBudgetAmount,
        startMonth,
      });
};
