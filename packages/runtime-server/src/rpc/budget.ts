import { BudgetRpcs } from "@recount/protocol/rpc/budget";
import { Effect } from "effect";

import { BudgetQueries } from "#capabilities/budget";
import { withWorkspaceExecution } from "#execution";

export const budgetRpcHandlersLayer = BudgetRpcs.toLayer({
  "budget/get": Effect.fn("Rpc.Budget.get")(function* () {
    const budgetQueries = yield* BudgetQueries;

    return yield* budgetQueries.get;
  }, withWorkspaceExecution),
});
