import { BillingRpcs } from "@recount/protocol/rpc/v1";
import { BillingQueries } from "@recount/runtime-server/billing";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const billingRpcHandlersLayer = BillingRpcs.toLayer({
  "v1/billing/get": withWorkspaceExecution(
    Effect.fn("Rpc.Billing.get")(function* () {
      const billingQueries = yield* BillingQueries;

      return yield* billingQueries.get;
    })
  ),
});
