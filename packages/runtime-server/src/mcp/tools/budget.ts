import { ProjectBurn, SetProjectBudgetCommand } from "@recount/domain/budget";
import { Effect, Schema } from "effect";
import { Tool } from "effect/ai";

import { BudgetQueries } from "#capabilities/budget";

import {
  makeMcpToolDefinition,
  makeSyncCommandMcpToolDefinition,
  readAnnotations,
  destructiveUpdateAnnotations,
} from "../mcp-tool-definition.ts";

export const budgetTools = {
  list_project_burns: makeMcpToolDefinition({
    name: "list_project_burns",
    title: "List Project Burns",
    description:
      "List Project Burn (tracked time value, Spend, and Project Budget) for every Project (Admin or Owner).",
    permissions: ["budget:read", "billing:read", "spend:read"],
    annotations: readAnnotations,
    parameters: Tool.EmptyParams,
    success: Schema.Struct({ projectBurns: Schema.Array(ProjectBurn) }),
    run: Effect.fnUntraced(function* () {
      const budgetQueries = yield* BudgetQueries;
      const projectBurns = yield* budgetQueries.listProjectBurns;

      return { projectBurns };
    }),
  }),

  set_project_budget: makeSyncCommandMcpToolDefinition(
    SetProjectBudgetCommand,
    {
      name: "set_project_budget",
      title: "Set Project Budget",
      description:
        "Set or clear (null) a fixed or monthly retainer Project Budget (Admin or Owner).",
      annotations: destructiveUpdateAnnotations,
      mapSuccess: {
        schema: Schema.Struct({
          projectBudget: SetProjectBudgetCommand.success,
        }),
        map: (projectBudget) => ({ projectBudget }),
      },
    }
  ),
} as const;
