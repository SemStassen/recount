import { ProjectBudgetAmount } from "@recount/domain/budget";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const ProjectBurnView = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(ProjectBudgetAmount),
  trackedDuration: Schema.Duration,
  unpricedDuration: Schema.Duration,
  spent: Schema.BigDecimal,
  isOverspent: Schema.Boolean,
});

export type ProjectBurnView = typeof ProjectBurnView.Type;

export const listProjectBurnsQuery = workspaceQuery(
  "v1/budget/list-project-burns",
  {
    schema: Schema.Array(ProjectBurnView),
    reactivityKeys: workspaceReactivityKeys("billing", "timeEntries"),
  }
);
