import { SupportRpcs } from "@recount/protocol/rpc/v1";
import { SupportOperations } from "@recount/runtime-server/support";
import { Effect } from "effect";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const SupportRpcHandlersLayer = SupportRpcs.toLayer({
  "v1/support/send-message": withWorkspaceExecution(
    Effect.fn("Rpc.Support.sendMessage")(function* (payload) {
      const supportOperations = yield* SupportOperations;

      yield* supportOperations.sendMessage(payload.message);
    })
  ),
});
