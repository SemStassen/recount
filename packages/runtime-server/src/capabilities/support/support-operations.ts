import type { SupportMessage } from "@recount/domain/support";
import { TooManyRequestsError, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

import { makeGetActingUser } from "#capabilities/workspace-member";
import { RateLimits } from "#rate-limits";

interface SupportOperationsShape {
  /** Mails the message from the acting Workspace Member's User. It writes no Workspace data, so it is not a Command. */
  readonly sendMessage: (
    message: SupportMessage
  ) => Effect.Effect<void, TooManyRequestsError>;
}

export class SupportOperations extends Context.Service<
  SupportOperations,
  SupportOperationsShape
>()("@recount/runtime-server/support/SupportOperations") {
  static readonly layer = Layer.effect(
    SupportOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const mailer = yield* Mailer;
      const rateLimits = yield* RateLimits;

      const getActingUser = yield* makeGetActingUser;

      return SupportOperations.of({
        sendMessage: Effect.fn("SupportOperations.sendMessage")(
          function* (message) {
            const user = yield* getActingUser();

            if (!(yield* rateLimits.allows("supportMessage", user.id))) {
              return yield* new TooManyRequestsError();
            }

            return yield* mailer.sendSupportMessage({
              message,
              sender: user,
              workspaceId: workspaceActor.workspaceId,
            });
          }
        ),
      });
    })
  );
}
