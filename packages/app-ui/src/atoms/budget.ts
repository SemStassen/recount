import { BudgetHealth, ProjectBudgetAmount } from "@recount/domain/billing";
import { Spend } from "@recount/domain/spend";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const ProjectCostView = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(
    Schema.Struct({ amount: ProjectBudgetAmount, health: BudgetHealth })
  ),
  timeCost: Schema.BigDecimal,
  uncostedDuration: Schema.Duration,
  spend: Schema.BigDecimal,
  estimatedSpend: Schema.BigDecimal,
  spent: Schema.BigDecimal,
});

export type ProjectCostView = typeof ProjectCostView.Type;

export const listProjectCostsQuery = workspaceQuery(
  "v1/budget/list-project-costs",
  {
    schema: Schema.Array(ProjectCostView),
    reactivityKeys: workspaceReactivityKeys("billing", "spends", "timeEntries"),
  }
);

const SpendView = Schema.Struct({
  ...Spend.fields,
  allocation: Schema.Struct({
    shares: Schema.Array(
      Schema.Struct({
        projectId: ProjectId,
        amount: Schema.BigDecimal,
        isEstimate: Schema.Boolean,
      })
    ),
    unassigned: Schema.BigDecimal,
  }),
});

export type SpendView = typeof SpendView.Type;

export const listSpendsQuery = workspaceQuery("v1/budget/list-spends", {
  schema: Schema.Array(SpendView),
  reactivityKeys: workspaceReactivityKeys("spends", "timeEntries"),
});
