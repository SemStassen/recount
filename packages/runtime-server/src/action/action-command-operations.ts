import type { ActionCommand, ActionCommands } from "@recount/domain/action";
import type { CommandOperation, CommandRejection } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { FileOperations } from "#capabilities/file";
import { ImportOperations } from "#capabilities/import";
import { IntegrationOperations } from "#capabilities/integration";
import { SupportOperations } from "#capabilities/support";
import { WorkspaceInvitationManagementOperations } from "#capabilities/workspace-invitation";
import { WorkspaceMemberManagementOperations } from "#capabilities/workspace-member";
import type { WorkspaceTransactionError } from "#workspace-transaction";

type ActionCommandTag = keyof ActionCommands;

/** One Operation for each Action Command, under its tag. */
type CommandHandlers = {
  readonly [Tag in ActionCommandTag]: CommandOperation<ActionCommands[Tag]>;
};

interface ActionCommandOperationsShape {
  readonly apply: <Command extends ActionCommand>(
    command: Command
  ) => Effect.Effect<
    ActionCommands[Command["_tag"]]["success"]["Type"],
    | CommandRejection<ActionCommands[Command["_tag"]]>
    | WorkspaceTransactionError
  >;
}

export class ActionCommandOperations extends Context.Service<
  ActionCommandOperations,
  ActionCommandOperationsShape
>()("@recount/runtime-server/ActionCommandOperations") {
  static readonly layer = Layer.effect(
    ActionCommandOperations,
    Effect.gen(function* () {
      const handlers: CommandHandlers = {
        ...(yield* FileOperations),
        ...(yield* ImportOperations),
        ...(yield* IntegrationOperations),
        ...(yield* SupportOperations),
        ...(yield* WorkspaceInvitationManagementOperations),
        ...(yield* WorkspaceMemberManagementOperations),
      };

      const applyTagged = <Tag extends ActionCommandTag>(
        tag: Tag,
        command: ActionCommands[Tag]["Type"]
      ) => handlers[tag](command);

      return ActionCommandOperations.of({
        apply: (command) =>
          applyTagged(command._tag, command).pipe(
            Effect.withSpan("ActionCommandOperations.apply")
          ),
      });
    })
  );
}
