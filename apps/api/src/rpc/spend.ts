import { SpendRpcs } from "@recount/protocol/rpc";
import { SpendQueries } from "@recount/runtime-server/spend";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const spendRpcHandlersLayer = SpendRpcs.toLayer({
  "spend/list": Effect.fn("Rpc.Spend.list")(
    function* () {
      const spendQueries = yield* SpendQueries;

      return yield* spendQueries.list;
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
    })
  ),
});
