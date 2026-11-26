import { UserActor } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { SessionRepository } from "./session-repository.ts";

interface SessionOperationsShape {
  readonly setLastActiveWorkspace: (
    workspaceId: WorkspaceId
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
        )(function* (workspaceId) {
          yield* sessionRepository.updateLastActiveWorkspace({
            id: userActor.sessionId,
            userId: userActor.userId,
            workspaceId,
          });
        }),
      });
    })
  );
}
