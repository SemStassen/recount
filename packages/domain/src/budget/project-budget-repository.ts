import type { ProjectId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ProjectBudget } from "./project-budget.ts";

interface ProjectBudgetRepositoryShape {
  readonly upsert: (
    projectId: ProjectId,
    budget: ProjectBudget
  ) => Effect.Effect<ProjectBudget>;
  readonly delete: (projectId: ProjectId) => Effect.Effect<void>;
}

export class ProjectBudgetRepository extends Context.Service<
  ProjectBudgetRepository,
  ProjectBudgetRepositoryShape
>()("@recount/domain/budget/ProjectBudgetRepository") {}
