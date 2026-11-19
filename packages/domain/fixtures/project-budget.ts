import { Schema } from "effect";

import { ProjectBudget, ProjectBudgetAmountFromString } from "#budget";

export type ProjectBudgetFixtureInput = Pick<ProjectBudget, "projectId"> & {
  readonly amount: string;
};

/** A Project Budget from its amount as typed in a form, such as "12000". */
export const makeProjectBudgetFixture = ({
  projectId,
  amount,
}: ProjectBudgetFixtureInput) =>
  ProjectBudget.make({
    projectId,
    amount: Schema.decodeSync(ProjectBudgetAmountFromString)(amount),
  });
