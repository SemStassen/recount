import { UserActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { SetLastActiveWorkspaceCommand } from "./commands.ts";
import { SessionRepository } from "./session-repository.ts";

interface SessionOperationsShape {
  readonly setLastActiveWorkspace: (
    command: SetLastActiveWorkspaceCommand
  ) => Effect.Effect<void>;
}

export class SessionOperations extends Context.Service<
  SessionOperations,
  SessionOperationsShape
>()("@recount/runtime-server/identity/SessionOperations") {
  static readonly layer = Layer.effect(
    SessionOperations,
    Effect.gen(function* () {
      const userActor = yield* UserActor;

      const sessionRepository = yield* SessionRepository;

      return SessionOperations.of({
        setLastActiveWorkspace: Effect.fn(
          "SessionOperations.setLastActiveWorkspace"
        )(function* (command) {
          yield* sessionRepository.updateLastActiveWorkspace({
            id: userActor.sessionId,
            userId: userActor.userId,
            workspaceId: command.workspaceId,
          });
        }),
      });
    })
  );
}
