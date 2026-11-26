import { SendSupportMessageCommand } from "@recount/domain/support";
import {
  makeCommandOperation,
  TooManyRequestsError,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

import { makeGetActingUser } from "#capabilities/workspace-member";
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

      const mailer = yield* Mailer;
      const rateLimits = yield* RateLimits;

      const getActingUser = yield* makeGetActingUser;

      return SupportOperations.of({
        sendMessage: makeCommandOperation(
          SendSupportMessageCommand,
          workspaceActor,
          Effect.fn("SupportOperations.sendMessage")(function* ({ message }) {
            const user = yield* getActingUser();

            if (!(yield* rateLimits.allows("supportMessage", user.id))) {
              return yield* new TooManyRequestsError();
            }

            return yield* mailer.sendSupportMessage({
              message,
              sender: user,
              workspaceId: workspaceActor.workspaceId,
            });
          })
        ),
      });
    })
  );
}
