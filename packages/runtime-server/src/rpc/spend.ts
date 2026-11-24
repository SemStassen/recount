import { SpendRpcs } from "@recount/protocol/rpc/spend";
import { Effect } from "effect";

import { SpendQueries } from "#capabilities/spend";
import { withWorkspaceExecution } from "#execution";

export const spendRpcHandlersLayer = SpendRpcs.toLayer({
  "spend/list": Effect.fn("Rpc.Spend.list")(function* () {
    const spendQueries = yield* SpendQueries;

    return yield* spendQueries.list;
  }, withWorkspaceExecution),
});
