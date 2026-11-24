import { ProjectId, WorkspaceCommand } from "@recount/kernel";
import { Schema } from "effect";

import { ProjectNotFoundError } from "#project";

import { ProjectBudgetAmount } from "./project-budget.ts";

export const SetProjectBudgetCommand = WorkspaceCommand(
  "budget/SetProjectBudget",
  {
    projectId: ProjectId,
    amount: Schema.NullOr(ProjectBudgetAmount),
  },
  {
    access: ["manageBilling"],
    rejects: [ProjectNotFoundError],
  }
);

export type SetProjectBudgetCommand = typeof SetProjectBudgetCommand.Type;
