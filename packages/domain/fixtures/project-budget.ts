import { Schema } from "effect";

import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
  ProjectBudgetRenewal,
} from "#budget";

export type ProjectBudgetFixtureInput = Pick<ProjectBudget, "projectId"> &
  Partial<Pick<ProjectBudget, "renewal">> & { readonly amount: string };

/** A Project Budget of one total, unless a test or seed sets its renewal, from its amount as typed in a form, such as "12000". */
export const makeProjectBudgetFixture = ({
  amount,
  ...projectBudget
}: ProjectBudgetFixtureInput) =>
  ProjectBudget.make({
    renewal: ProjectBudgetRenewal.cases.Never.make({}),
    amount: Schema.decodeSync(ProjectBudgetAmountFromString)(amount),
    ...projectBudget,
  });
