import { BillingRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { BillingQueries } from "#capabilities/billing";

import { withWorkspaceExecution } from "../execution/request-execution.ts";

export const billingRpcHandlersLayer = BillingRpcs.toLayer({
  "billing/get": Effect.fn("Rpc.Billing.get")(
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
});
