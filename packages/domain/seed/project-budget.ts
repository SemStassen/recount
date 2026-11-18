import { Schema } from "effect";

import { ProjectBudget, ProjectBudgetAmountFromString } from "#budget";

export type ProjectBudgetSeedInput = Pick<ProjectBudget, "projectId"> & {
  readonly amount: string;
};

/** A Project Budget from its amount as typed in a form, such as "12000". */
export const makeProjectBudgetSeed = ({
  projectId,
  amount,
}: ProjectBudgetSeedInput) =>
  ProjectBudget.make({
    projectId,
    amount: Schema.decodeSync(ProjectBudgetAmountFromString)(amount),
  });
