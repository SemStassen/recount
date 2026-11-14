import { BudgetRpcs } from "@recount/protocol/rpc/v1";
import { BudgetQueries } from "@recount/runtime-server/budget";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const budgetRpcHandlersLayer = BudgetRpcs.toLayer({
  "v1/budget/list-project-costs": Effect.fn("Rpc.Budget.listProjectCosts")(
    function* () {
      const budgetQueries = yield* BudgetQueries;

      return yield* budgetQueries.listProjectCosts;
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
    })
  ),
  "v1/budget/list-spends": Effect.fn("Rpc.Budget.listSpends")(
    function* () {
      const budgetQueries = yield* BudgetQueries;

      return yield* budgetQueries.listSpends;
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
    })
  ),
});
