import { BillingRpcs } from "@recount/protocol/rpc/v1";
import { BillingQueries } from "@recount/runtime-server/billing";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const billingRpcHandlersLayer = BillingRpcs.toLayer({
  "v1/billing/get": Effect.fn("Rpc.Billing.get")(
    function* () {
      const billingQueries = yield* BillingQueries;

      return yield* billingQueries.get;
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
    })
  ),
  "v1/billing/list-project-time": Effect.fn("Rpc.Billing.listProjectTime")(
    function* () {
      const billingQueries = yield* BillingQueries;

      return yield* billingQueries.listProjectTime;
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
    })
  ),
});
