import { BudgetRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { BudgetQueries } from "#capabilities/budget";

import { withWorkspaceExecution } from "../execution/request-execution.ts";

export const budgetRpcHandlersLayer = BudgetRpcs.toLayer({
  "budget/list-project-burns": Effect.fn("Rpc.Budget.listProjectBurns")(
    function* () {
      const budgetQueries = yield* BudgetQueries;

      return yield* budgetQueries.listProjectBurns;
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
    })
  ),
});
