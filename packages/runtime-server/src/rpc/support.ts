import { SendSupportMessageCommand } from "@recount/domain/support";
import { SupportRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { SupportOperations } from "#capabilities/support";
import { withWorkspaceExecution } from "#execution";

export const supportRpcHandlersLayer = SupportRpcs.toLayer({
  "support/send-message": Effect.fn("Rpc.Support.sendMessage")(function* (
    payload
  ) {
    const supportOperations = yield* SupportOperations;

    const command = SendSupportMessageCommand.make({
      input: payload,
    });

    return yield* supportOperations.sendMessage(command);
  }, withWorkspaceExecution),
});
