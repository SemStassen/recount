import { SupportRpcs } from "@recount/protocol/rpc/support";
import { Effect } from "effect";

import { SupportOperations } from "#capabilities/support";
import { withWorkspaceUserExecution } from "#execution";

export const supportRpcHandlersLayer = SupportRpcs.toLayer({
  "support/SendSupportMessage": Effect.fn("Rpc.Support.sendMessage")(function* (
    command
  ) {
    const supportOperations = yield* SupportOperations;

    return yield* supportOperations.sendMessage(command);
  }, withWorkspaceUserExecution),
});
