import {
  ProjectId,
  WorkspaceCommand,
  workspaceMembersWith,
} from "@recount/kernel";
import { Schema } from "effect";

import { ProjectNotFoundError } from "#project";

import { ProjectBudget, ProjectBudgetSpec } from "./project-budget.ts";

export const SetProjectBudgetCommand = WorkspaceCommand(
  "budget/SetProjectBudget",
  {
    projectId: ProjectId,
    budget: Schema.NullOr(ProjectBudgetSpec),
  },
  {
    lane: "sync",
    access: workspaceMembersWith("budget:write"),
    success: Schema.NullOr(ProjectBudget),
    rejects: [ProjectNotFoundError],
  }
);
