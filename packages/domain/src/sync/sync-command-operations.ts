import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityOperations } from "#activity/operations";
import { BillingOperations } from "#billing/operations";
import { BudgetOperations } from "#budget/operations";
import { ClientOperations } from "#client/operations";
import type { CommandRejectionOf, CommandResult } from "#command";
import { ProjectOperations } from "#project/operations";
import { SpendOperations } from "#spend/operations";
import { TimeEntryOperations } from "#time-entry/operations";
import { WorkspaceMemberOperations } from "#workspace-member/operations";
import { WorkspaceOperations } from "#workspace/operations";

import type {
  SyncCommand,
  SyncCommands,
  SyncCommandTag,
} from "./sync-command.ts";

/**
 * One Operation for each Sync Command. Each is a `CommandOperation`, so it checks the Command's
 * access and fails only with the rejections its Command declares.
 */
type CommandHandlers = {
  readonly [Tag in SyncCommandTag]: CommandOperation<SyncCommands[Tag]>;
};

interface SyncCommandOperationsShape {
  readonly apply: <Command extends SyncCommand>(
    command: Command
  ) => Effect.Effect<CommandResult<Command>, CommandRejectionOf<Command>>;
}

export class SyncCommandOperations extends Context.Service<
  SyncCommandOperations,
  SyncCommandOperationsShape
>()("@recount/domain/sync/SyncCommandOperations") {
  static readonly layer = Layer.effect(
    SyncCommandOperations,
    Effect.gen(function* () {
      const handlers: CommandHandlers = {
        ...(yield* ActivityOperations),
        ...(yield* BillingOperations),
        ...(yield* BudgetOperations),
        ...(yield* ClientOperations),
        ...(yield* ProjectOperations),
        ...(yield* SpendOperations),
        ...(yield* TimeEntryOperations),
        ...(yield* WorkspaceOperations),
        ...(yield* WorkspaceMemberOperations),
      };

      const applyTagged = <Tag extends SyncCommandTag>(
        tag: Tag,
        command: SyncCommands[Tag]["Type"]
      ) => handlers[tag](command);

      return SyncCommandOperations.of({
        apply: (command) =>
          applyTagged(command._tag, command).pipe(
            Effect.withSpan("SyncCommandOperations.apply")
          ),
      });
    })
  );
}
