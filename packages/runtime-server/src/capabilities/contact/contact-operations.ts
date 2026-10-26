import { WorkspaceLookupRepository } from "@recount/domain/workspace";
import { UserActor, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Context, Effect, Layer } from "effect";

interface ContactOperationsShape {
  readonly send: (message: string) => Effect.Effect<void>;
}

export class ContactOperations extends Context.Service<
  ContactOperations,
  ContactOperationsShape
>()("@recount/runtime-server/ContactOperations") {
  static readonly layer = Layer.effect(
    ContactOperations,
    Effect.gen(function* () {
      const actor = yield* WorkspaceActor;
      const user = yield* UserActor;

      const workspaceLookup = yield* WorkspaceLookupRepository;
      const mailer = yield* Mailer;

      return ContactOperations.of({
        send: Effect.fn("ContactOperations.send")(function* (message: string) {
          const workspace = yield* workspaceLookup
            .getById(actor.workspaceId)
            .pipe(Effect.orDie);

          yield* mailer.sendContactMessage({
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
