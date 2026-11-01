import { UserActor, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

import type { SendSupportMessageCommand } from "./commands.ts";

interface SupportOperationsShape {
  readonly sendMessage: (
    command: SendSupportMessageCommand
  ) => Effect.Effect<void>;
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

      return SupportOperations.of({
        sendMessage: Effect.fn("SupportOperations.sendMessage")(function* ({
          message,
        }) {
          yield* mailer.sendSupportMessage({
            message,
            sender: {
              id: userActor.userId,
              fullName: userActor.fullName,
              email: userActor.email,
            },
            workspaceId: workspaceActor.workspaceId,
          });
        }),
      });
    })
  );
}
