import {
  SendSupportMessageCommand,
  TooManyRequestsError,
} from "@recount/domain/support";
import {
  makeCommandOperation,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

import { RateLimits } from "#rate-limits";

interface SupportOperationsShape {
  readonly sendMessage: CommandOperation<
    typeof SendSupportMessageCommand,
    void
  >;
}

export class SupportOperations extends Context.Service<
  SupportOperations,
  SupportOperationsShape
>()("@recount/runtime-server/support/SupportOperations") {
  static readonly layer = Layer.effect(
    SupportOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const userActor = yield* UserActor;
      const rateLimits = yield* RateLimits;
      const mailer = yield* Mailer;

      return SupportOperations.of({
        sendMessage: makeCommandOperation(
          SendSupportMessageCommand,
          workspaceActor,
          Effect.fn("SupportOperations.sendMessage")(function* ({
            input: { message },
          }) {
            if (
              !(yield* rateLimits.allows("supportMessage", userActor.userId))
            ) {
              return yield* new TooManyRequestsError();
            }

            return yield* mailer.sendSupportMessage({
              message,
              sender: {
                id: userActor.userId,
                fullName: userActor.fullName,
                email: userActor.email,
              },
              workspaceId: workspaceActor.workspaceId,
            });
          })
        ),
      });
    })
  );
}
