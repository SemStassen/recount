import {
  workspaceMembersWith,
  ProjectId,
  WorkspaceCommand,
} from "@recount/kernel";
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
    access: workspaceMembersWith("manageBilling"),
    rejects: [ProjectNotFoundError],
  }
);

export type SetProjectBudgetCommand = typeof SetProjectBudgetCommand.Type;

export const budgetSyncCommands = [SetProjectBudgetCommand] as const;
