import * as actionCommands from "@recount/domain/support/action-commands";
import {
  makeCommandOperation,
  TooManyRequestsError,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperations } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

import { makeGetActingUser } from "#capabilities/workspace-member";
import { RateLimits } from "#rate-limits";

export class SupportOperations extends Context.Service<
  SupportOperations,
  CommandOperations<typeof actionCommands>
>()("@recount/runtime-server/support/SupportOperations") {
  static readonly layer = Layer.effect(
    SupportOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const mailer = yield* Mailer;
      const rateLimits = yield* RateLimits;

      const getActingUser = yield* makeGetActingUser;

      return SupportOperations.of({
        "support/SendSupportMessage": makeCommandOperation(
          actionCommands.SendSupportMessageCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ message }) {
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
