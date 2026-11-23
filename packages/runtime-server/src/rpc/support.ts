import { UserActor } from "@recount/kernel";
import { SupportRpcs } from "@recount/protocol/rpc";
import { TooManyRequestsError } from "@recount/protocol/rpc/errors";
import { Effect } from "effect";

import {
  SendSupportMessageCommand,
  SupportOperations,
} from "#capabilities/support";
import { withWorkspaceExecution } from "#execution";
import { RateLimits } from "#rate-limits";

export const supportRpcHandlersLayer = SupportRpcs.toLayer({
  "support/send-message": Effect.fn("Rpc.Support.sendMessage")(function* (
    payload
  ) {
    const userActor = yield* UserActor;
    const rateLimits = yield* RateLimits;
    const supportOperations = yield* SupportOperations;

    if (!(yield* rateLimits.allows("supportMessage", userActor.userId))) {
      return yield* new TooManyRequestsError();
    }

    const command = SendSupportMessageCommand.make({
      input: payload,
    });

    return yield* supportOperations.sendMessage(command);
  }, withWorkspaceExecution),
});
