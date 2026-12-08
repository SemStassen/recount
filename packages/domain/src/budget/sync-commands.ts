import {
  ProjectId,
  WorkspaceCommand,
  workspaceMembersWith,
} from "@recount/kernel";
import { Schema } from "effect";

import { ProjectNotFoundError } from "#project";

import { Budget, ProjectBudget } from "./project-budget.ts";

export const SetProjectBudgetCommand = WorkspaceCommand(
  "budget/SetProjectBudget",
  {
    projectId: ProjectId,
    budget: Schema.NullOr(Budget),
  },
  {
    lane: "sync",
    access: workspaceMembersWith("budget:write"),
    success: Schema.NullOr(ProjectBudget),
    rejects: [ProjectNotFoundError],
  }
);
