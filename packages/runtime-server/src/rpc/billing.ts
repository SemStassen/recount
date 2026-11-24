import { BillingRpcs } from "@recount/protocol/rpc/billing";
import { Effect } from "effect";

import { BillingQueries } from "#capabilities/billing";
import { withWorkspaceExecution } from "#execution";

export const billingRpcHandlersLayer = BillingRpcs.toLayer({
  "billing/get": Effect.fn("Rpc.Billing.get")(function* () {
    const billingQueries = yield* BillingQueries;

    return yield* billingQueries.get;
  }, withWorkspaceExecution),
});
