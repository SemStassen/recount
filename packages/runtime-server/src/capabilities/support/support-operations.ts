import { SendSupportMessageCommand } from "@recount/domain/support";
import {
  makePreparedCommandOperation,
  TooManyRequestsError,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

import { RateLimits } from "#rate-limits";

interface SupportOperationsShape {
  readonly sendMessage: CommandOperation<typeof SendSupportMessageCommand>;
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

      const mailer = yield* Mailer;
      const rateLimits = yield* RateLimits;

      return SupportOperations.of({
        // The mail is the whole effect, so it goes before the commit: a crash between the two
        // sends it twice rather than never.
        sendMessage: makePreparedCommandOperation(
          SendSupportMessageCommand,
          workspaceActor,
          Effect.fn("SupportOperations.sendMessage")(function* ({ message }) {
            if (
              !(yield* rateLimits.allows("supportMessage", userActor.userId))
            ) {
              return yield* new TooManyRequestsError();
            }

            yield* mailer.sendSupportMessage({
              message,
              sender: {
                id: userActor.userId,
                fullName: userActor.fullName,
                email: userActor.email,
              },
              workspaceId: workspaceActor.workspaceId,
            });

            return () => Effect.void;
          })
        ),
      });
    })
  );
}
