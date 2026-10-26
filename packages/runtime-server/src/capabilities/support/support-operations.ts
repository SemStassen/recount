import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import { UserActor, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

interface SupportOperationsShape {
  readonly sendMessage: (message: string) => Effect.Effect<void>;
}

export class SupportOperations extends Context.Service<
  SupportOperations,
  SupportOperationsShape
>()("@recount/runtime-server/SupportOperations") {
  static readonly layer = Layer.effect(
    SupportOperations,
    Effect.gen(function* () {
      const actor = yield* WorkspaceActor;
      const user = yield* UserActor;

      const workspaceLookup = yield* WorkspaceLookupRepository;
      const mailer = yield* Mailer;

      return SupportOperations.of({
        sendMessage: Effect.fn("SupportOperations.sendMessage")(function* (
          message: string
        ) {
          const workspace = yield* workspaceLookup
            .getById(actor.workspaceId)
            .pipe(Effect.orDie);

          yield* mailer.sendSupportMessage({
            message,
            sender: {
              id: user.userId,
              fullName: user.fullName,
              email: user.email,
            },
            workspace,
          });
        }),
      });
    })
  );
}
