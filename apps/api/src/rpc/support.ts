import { UserActor } from "@recount/kernel";
import { SupportRpcs } from "@recount/protocol/rpc/v1";
import { SupportOperations } from "@recount/runtime-server/support";
import { Effect } from "effect";

import { RateLimits } from "../rate-limits.ts";
import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const SupportRpcHandlersLayer = SupportRpcs.toLayer({
  "v1/support/send-message": withWorkspaceExecution(
    Effect.fn("Rpc.Support.sendMessage")(function* (payload) {
      const user = yield* UserActor;
      const rateLimits = yield* RateLimits;
      const supportOperations = yield* SupportOperations;

      if (!(yield* rateLimits.allows("supportMessage", user.userId))) {
        return yield* Effect.die(
          new Error("Support message rate limit exceeded")
        );
      }

      return yield* supportOperations.sendMessage(payload.message);
    })
  ),
});
