import {
  workspaceMembersWith,
  ProjectId,
  WorkspaceCommand,
} from "@recount/kernel";
import { Schema, Struct } from "effect";

import { ProjectNotFoundError } from "#project";

import { ProjectBudget } from "./project-budget.ts";

export const SetProjectBudgetCommand = WorkspaceCommand(
  "budget/SetProjectBudget",
  {
    projectId: ProjectId,
    budget: Schema.NullOr(
      Schema.Struct(Struct.omit(ProjectBudget.fields, ["projectId"]))
    ),
  },
  {
    lane: "sync",
    access: workspaceMembersWith("budget:write"),
    rejects: [ProjectNotFoundError],
    success: Schema.NullOr(ProjectBudget),
  }
);

export type SetProjectBudgetCommand = typeof SetProjectBudgetCommand.Type;
