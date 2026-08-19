import type { RepositoryError } from "@recount/kernel";
import { SessionId, UserId, WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import * as S from "effect/Schema";

import { SessionRepository } from "./session-repository.service.ts";

export const SetLastActiveWorkspace = {
  Command: S.Struct({
    sessionId: SessionId,
    userId: UserId,
    workspaceId: WorkspaceId,
  }),
};

interface IdentityCommandsShape {
  readonly setLastActiveWorkspace: (
    command: typeof SetLastActiveWorkspace.Command.Type
  ) => Effect.Effect<void, RepositoryError.Unexpected>;
}

export class IdentityCommands extends Context.Service<
  IdentityCommands,
  IdentityCommandsShape
>()("@recount/identity/IdentityCommands") {
  static readonly layer = Layer.effect(
    IdentityCommands,
    Effect.gen(function* () {
      const sessionRepo = yield* SessionRepository;

      return IdentityCommands.of({
        setLastActiveWorkspace: Effect.fn(
          "IdentityCommands.setLastActiveWorkspace"
        )(function* (command) {
          return yield* sessionRepo.setLastActiveWorkspace({
            id: command.sessionId,
            ...command,
          });
        }),
      });
    })
  );
}
