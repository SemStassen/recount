import { Schema } from "effect";

import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
  ProjectBudgetRenewal,
} from "#budget";

export type ProjectBudgetFixtureInput = Pick<ProjectBudget, "projectId"> &
  Partial<Pick<ProjectBudget, "renewal">> & { readonly amount: string };

/** A Project Budget from its amount as typed in a form, such as "12000". It is one total unless the input sets a renewal. */
export const makeProjectBudgetFixture = ({
  amount,
  ...projectBudget
}: ProjectBudgetFixtureInput) =>
  ProjectBudget.make({
    renewal: ProjectBudgetRenewal.cases.Never.make({}),
    amount: Schema.decodeSync(ProjectBudgetAmountFromString)(amount),
    ...projectBudget,
  });
