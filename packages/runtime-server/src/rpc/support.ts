import { UserActor } from "@recount/kernel";
import { SupportRpcs } from "@recount/protocol/rpc";
import { TooManyRequestsError } from "@recount/protocol/rpc/errors";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import {
  SendSupportMessageCommand,
  SupportOperations,
} from "#capabilities/support";

import { withWorkspaceExecution } from "../execution/request-execution.ts";
import { RateLimits } from "../rate-limits/rate-limits.ts";

export const supportRpcHandlersLayer = SupportRpcs.toLayer({
  "support/send-message": Effect.fn("Rpc.Support.sendMessage")(
    function* (payload) {
      const userActor = yield* UserActor;
      const rateLimits = yield* RateLimits;
      const supportOperations = yield* SupportOperations;

      if (!(yield* rateLimits.allows("supportMessage", userActor.userId))) {
        return yield* new TooManyRequestsError();
      }

      const command = yield* SendSupportMessageCommand.makeEffect({
        input: payload,
      });

      return yield* supportOperations.sendMessage(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    )
  ),
});
