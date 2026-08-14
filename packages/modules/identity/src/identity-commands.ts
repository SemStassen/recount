import type { RepositoryError } from "@recount/kernel";
import { SessionId, UserId, WorkspaceId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import * as S from "effect/Schema";

import { SessionRepository } from "./session-repository.service.ts";
import { UserRepository } from "./user-repository.service.ts";
import type { User } from "./user.entity.ts";
import { createUser, UserCreate } from "./user.entity.ts";

export const CreateUser = {
  Command: UserCreate,
};

export const SetLastActiveWorkspace = {
  Command: S.Struct({
    sessionId: SessionId,
    userId: UserId,
    workspaceId: WorkspaceId,
  }),
};

interface IdentityCommandsShape {
  readonly createUser: (
    command: typeof CreateUser.Command.Type
  ) => Effect.Effect<User, RepositoryError.Unexpected>;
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
      const userRepo = yield* UserRepository;
      const sessionRepo = yield* SessionRepository;

      return IdentityCommands.of({
        createUser: Effect.fn("IdentityCommands.createUser")(
          function* (command) {
            return yield* userRepo.insert(createUser(command));
          }
        ),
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
