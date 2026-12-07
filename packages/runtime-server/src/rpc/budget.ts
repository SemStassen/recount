import { BudgetRpcs } from "@recount/protocol/rpc/budget";
import { Effect } from "effect";

import { BudgetQueries } from "#capabilities/budget";
import { withWorkspaceExecution } from "#execution";

export const budgetRpcHandlersLayer = BudgetRpcs.toLayer({
  "budget/list-project-burns": Effect.fn("Rpc.Budget.listProjectBurns")(
    function* () {
      const budgetQueries = yield* BudgetQueries;

      return yield* budgetQueries.listProjectBurns;
    },
    withWorkspaceExecution
  ),
  "budget/list-retainer-periods": Effect.fn("Rpc.Budget.listRetainerPeriods")(
    function* () {
      const budgetQueries = yield* BudgetQueries;

      return yield* budgetQueries.listRetainerPeriods;
    },
    withWorkspaceExecution
  ),
});
