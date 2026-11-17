import { ProjectBudgetAmount } from "@recount/domain/budget";
import { Spend } from "@recount/domain/spend";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const ProjectBurnView = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(ProjectBudgetAmount),
  trackedDuration: Schema.Duration,
  timeAmount: Schema.BigDecimal,
  unpricedDuration: Schema.Duration,
  spend: Schema.BigDecimal,
  estimatedSpend: Schema.BigDecimal,
  spent: Schema.BigDecimal,
  isOverspent: Schema.Boolean,
});

export type ProjectBurnView = typeof ProjectBurnView.Type;

export const listProjectBurnsQuery = workspaceQuery(
  "v1/budget/list-project-burns",
  {
    schema: Schema.Array(ProjectBurnView),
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
