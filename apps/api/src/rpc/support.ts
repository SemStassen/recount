import { UserActor } from "@recount/kernel";
import { SupportRpcs } from "@recount/protocol/rpc/v1";
import { TooManyRequestsError } from "@recount/protocol/rpc/v1/errors";
import {
  SendSupportMessageCommand,
  SupportOperations,
} from "@recount/runtime-server/support";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { RateLimits } from "../rate-limits.ts";
import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const supportRpcHandlersLayer = SupportRpcs.toLayer({
  "v1/support/send-message": withWorkspaceExecution(
    Effect.fn("Rpc.Support.sendMessage")(
      function* (payload) {
        const userActor = yield* UserActor;
        const rateLimits = yield* RateLimits;
        const supportOperations = yield* SupportOperations;

        if (!(yield* rateLimits.allows("supportMessage", userActor.userId))) {
          return yield* TooManyRequestsError.make();
        }

        const command = yield* SendSupportMessageCommand.makeEffect(payload);

        return yield* supportOperations.sendMessage(command);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(HttpApiError.BadRequest.make())
      )
    )
  ),
});
