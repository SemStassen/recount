import * as actionCommands from "@recount/domain/support/action-commands";
import { TooManyRequestsError, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

import { makeGetActingUser } from "#capabilities/workspace-member";
import { makeActionOperation } from "#command/action-operation";
import type { ActionOperations } from "#command/action-operation";
import { RateLimits } from "#rate-limits";

export class SupportOperations extends Context.Service<
  SupportOperations,
  ActionOperations<typeof actionCommands>
>()("@recount/runtime-server/support/SupportOperations") {
  static readonly layer = Layer.effect(
    SupportOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;

      const mailer = yield* Mailer;
      const rateLimits = yield* RateLimits;

      const getActingUser = yield* makeGetActingUser;

      return SupportOperations.of({
        "support/SendSupportMessage": makeActionOperation(
          actionCommands.SendSupportMessageCommand,
          workspaceActor,
          {
            prepare: Effect.fnUntraced(function* ({ message }) {
              const user = yield* getActingUser();

              if (!(yield* rateLimits.allows("supportMessage", user.id))) {
                return yield* new TooManyRequestsError();
              }

              return yield* mailer.sendSupportMessage({
                message,
                sender: user,
                workspaceId: workspaceActor.workspaceId,
              });
            }),
            apply: () => Effect.void,
          }
        ),
      });
    })
  );
}
