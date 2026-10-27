import { UserActor } from "@recount/kernel";
import { SupportRpcs } from "@recount/protocol/rpc/v1";
import { TooManyRequestsError } from "@recount/protocol/rpc/v1/errors";
import { SupportOperations } from "@recount/runtime-server/support";
import { Effect } from "effect";

import { RateLimits } from "../rate-limits.ts";
import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const supportRpcHandlersLayer = SupportRpcs.toLayer({
  "v1/support/send-message": withWorkspaceExecution(
    Effect.fn("Rpc.Support.sendMessage")(function* (payload) {
      const user = yield* UserActor;
      const rateLimits = yield* RateLimits;
      const supportOperations = yield* SupportOperations;

      if (!(yield* rateLimits.allows("supportMessage", user.userId))) {
        return yield* new TooManyRequestsError();
      }

      return yield* supportOperations.sendMessage(payload.message);
    })
  ),
});
