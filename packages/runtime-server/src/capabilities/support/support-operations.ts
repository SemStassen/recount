import {
  makeCommandOperationWithoutTransaction,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

import { SendSupportMessageCommand } from "./commands.ts";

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

      const mailer = yield* Mailer;

      return SupportOperations.of({
        sendMessage: yield* makeCommandOperationWithoutTransaction(
          SendSupportMessageCommand,
          Effect.fn("SupportOperations.sendMessage")(function* ({
            input: { message },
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
          })
        ),
      });
    })
  );
}
