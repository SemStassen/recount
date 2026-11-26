import type { UserCommand, UserCommands } from "@recount/domain/command";
import { UserPreferencesOperations } from "@recount/domain/identity/operations";
import type { UserOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { WorkspaceCreationOperations } from "#capabilities/workspace";
import { WorkspaceInvitationRecipientOperations } from "#capabilities/workspace-invitation";

type UserCommandTag = keyof UserCommands;

/** One Operation for each User Command, under its tag. */
type UserOperationsByTag = {
  readonly [Tag in UserCommandTag]: UserOperation<UserCommands[Tag]>;
};

interface UserCommandDispatcherShape {
  /** Runs a User Command. It has no Workspace, so it has no envelope and enters no Command Log. */
  readonly dispatch: <Command extends UserCommand>(
    command: Command
  ) => Effect.Effect<
    UserCommands[Command["_tag"]]["success"]["Type"],
    UserCommands[Command["_tag"]]["error"]["Type"]
  >;
}

export class UserCommandDispatcher extends Context.Service<
  UserCommandDispatcher,
  UserCommandDispatcherShape
>()("@recount/runtime-server/UserCommandDispatcher") {
  static readonly layer = Layer.effect(
    UserCommandDispatcher,
    Effect.gen(function* () {
      const operations: UserOperationsByTag = {
        ...(yield* UserPreferencesOperations),
        ...(yield* WorkspaceCreationOperations),
        ...(yield* WorkspaceInvitationRecipientOperations),
      };

      const dispatchTagged = <Tag extends UserCommandTag>(
        tag: Tag,
        command: UserCommands[Tag]["Type"]
      ) => operations[tag](command);

      return UserCommandDispatcher.of({
        dispatch: <Command extends UserCommand>(command: Command) =>
          dispatchTagged<Command["_tag"]>(command._tag, command),
      });
    })
  );
}
