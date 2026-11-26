import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import {
  ActivityOperations,
  activitySyncCommandHandlers,
} from "#activity/operations";
import {
  BillingOperations,
  billingSyncCommandHandlers,
} from "#billing/operations";
import {
  BudgetOperations,
  budgetSyncCommandHandlers,
} from "#budget/operations";
import {
  ClientOperations,
  clientSyncCommandHandlers,
} from "#client/operations";
import {
  ProjectOperations,
  projectSyncCommandHandlers,
} from "#project/operations";
import { SpendOperations, spendSyncCommandHandlers } from "#spend/operations";
import {
  TimeEntryOperations,
  timeEntrySyncCommandHandlers,
} from "#time-entry/operations";
import {
  WorkspaceMemberOperations,
  workspaceMemberSyncCommandHandlers,
} from "#workspace-member/operations";
import {
  WorkspaceOperations,
  workspaceSyncCommandHandlers,
} from "#workspace/operations";

import type {
  SyncCommand,
  SyncCommandRejection,
  SyncCommandResult,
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
  ) => Effect.Effect<SyncCommandResult<Command>, SyncCommandRejection<Command>>;
}

export class SyncCommandOperations extends Context.Service<
  SyncCommandOperations,
  SyncCommandOperationsShape
>()("@recount/domain/sync/SyncCommandOperations") {
  static readonly layer = Layer.effect(
    SyncCommandOperations,
    Effect.gen(function* () {
      const activityOperations = yield* ActivityOperations;
      const billingOperations = yield* BillingOperations;
      const budgetOperations = yield* BudgetOperations;
      const clientOperations = yield* ClientOperations;
      const projectOperations = yield* ProjectOperations;
      const spendOperations = yield* SpendOperations;
      const timeEntryOperations = yield* TimeEntryOperations;
      const workspaceOperations = yield* WorkspaceOperations;
      const workspaceMemberOperations = yield* WorkspaceMemberOperations;

      const handlers: CommandHandlers = {
        ...activitySyncCommandHandlers(activityOperations),
        ...billingSyncCommandHandlers(billingOperations),
        ...budgetSyncCommandHandlers(budgetOperations),
        ...clientSyncCommandHandlers(clientOperations),
        ...projectSyncCommandHandlers(projectOperations),
        ...spendSyncCommandHandlers(spendOperations),
        ...timeEntrySyncCommandHandlers(timeEntryOperations),
        ...workspaceSyncCommandHandlers(workspaceOperations),
        ...workspaceMemberSyncCommandHandlers(workspaceMemberOperations),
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
