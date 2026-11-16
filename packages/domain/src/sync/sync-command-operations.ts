import type { CommandOperation, CommandRejection } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityOperations } from "#activity";
import { BillingOperations } from "#billing";
import { BudgetOperations } from "#budget";
import { ClientOperations } from "#client";
import { ProjectOperations } from "#project";
import { SpendOperations } from "#spend";
import { TimeEntryOperations } from "#time-entry";
import { WorkspaceOperations } from "#workspace";
import { WorkspaceMemberOperations } from "#workspace-member";

import { SyncCommand } from "./sync-command.ts";

export type SyncCommandRejection<Command extends SyncCommand> =
  CommandRejection<(typeof SyncCommand.cases)[Command["_tag"]]>;

/**
 * One Operation for each Sync Command. Each is a `CommandOperation`, so it checks the Command's
 * access and fails only with the rejections its Command declares.
 */
type CommandHandlers = {
  readonly [Tag in SyncCommand["_tag"]]: CommandOperation<
    (typeof SyncCommand.cases)[Tag],
    unknown
  >;
};

interface SyncCommandOperationsShape {
  readonly apply: <Command extends SyncCommand>(
    command: Command
  ) => Effect.Effect<unknown, SyncCommandRejection<Command>>;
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
        "activity/CreateActivity": activityOperations.create,
        "activity/UpdateActivity": activityOperations.update,
        "activity/ArchiveActivity": activityOperations.archive,
        "activity/UnarchiveActivity": activityOperations.unarchive,
        "activity/DeleteActivity": activityOperations.delete,
        "billing/SetHourlyRate": billingOperations.setHourlyRate,
        "billing/UpdateBillingSettings": billingOperations.updateSettings,
        "budget/SetProjectBudget": budgetOperations.setProjectBudget,
        "client/CreateClient": clientOperations.create,
        "client/UpdateClient": clientOperations.update,
        "client/ArchiveClient": clientOperations.archive,
        "client/UnarchiveClient": clientOperations.unarchive,
        "client/DeleteClient": clientOperations.delete,
        "project/CreateProject": projectOperations.create,
        "project/UpdateProject": projectOperations.update,
        "project/ArchiveProject": projectOperations.archive,
        "project/UnarchiveProject": projectOperations.unarchive,
        "project/DeleteProject": projectOperations.delete,
        "spend/CreateSpend": spendOperations.create,
        "spend/UpdateSpend": spendOperations.update,
        "spend/DeleteSpend": spendOperations.delete,
        "time-entry/CreateTimeEntry": timeEntryOperations.create,
        "time-entry/UpdateTimeEntry": timeEntryOperations.update,
        "time-entry/DeleteTimeEntry": timeEntryOperations.delete,
        "workspace/UpdateWorkspace": workspaceOperations.update,
        "workspace-member/UpdateSelfWorkspaceMember":
          workspaceMemberOperations.updateSelf,
      };

      return SyncCommandOperations.of({
        apply: (command) => SyncCommand.match(command, handlers),
      });
    })
  );
}
