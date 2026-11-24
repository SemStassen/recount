import { SupportRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { SupportOperations } from "#capabilities/support";
import { withWorkspaceExecution } from "#execution";

export const supportRpcHandlersLayer = SupportRpcs.toLayer({
  "support/SendSupportMessage": Effect.fn("Rpc.Support.sendMessage")(function* (
    command
  ) {
    const supportOperations = yield* SupportOperations;

    return yield* supportOperations.sendMessage(command);
  }, withWorkspaceExecution),
});
