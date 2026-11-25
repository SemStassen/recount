import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer, Result, Schema } from "effect";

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
  connectorSyncCommandHandlers,
  LinkOperations,
} from "#connector/operations";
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

import { SyncCommand } from "./sync-command.ts";
import type { SyncCommandRejection } from "./sync-command.ts";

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

const isDeclaredSyncCommandRejection = <Command extends SyncCommand>(
  command: Command,
  error: SyncCommandRejection<SyncCommand>
): error is SyncCommandRejection<Command> =>
  Schema.is(SyncCommand.cases[command._tag].error)(error);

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
      const linkOperations = yield* LinkOperations;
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
        ...connectorSyncCommandHandlers(linkOperations),
        ...projectSyncCommandHandlers(projectOperations),
        ...spendSyncCommandHandlers(spendOperations),
        ...timeEntrySyncCommandHandlers(timeEntryOperations),
        ...workspaceSyncCommandHandlers(workspaceOperations),
        ...workspaceMemberSyncCommandHandlers(workspaceMemberOperations),
      };

      return SyncCommandOperations.of({
        apply: <Command extends SyncCommand>(command: Command) =>
          Effect.result(SyncCommand.match(command, handlers)).pipe(
            Effect.flatMap(
              (result): Effect.Effect<unknown, SyncCommandRejection<Command>> =>
                Result.match(result, {
                  onSuccess: Effect.succeed,
                  // SyncCommand.match widens the failure channel across all cases; narrow back without a cast.
                  onFailure: (error) =>
                    isDeclaredSyncCommandRejection(command, error)
                      ? Effect.fail(error)
                      : Effect.die(error),
                })
            ),
            Effect.withSpan("SyncCommandOperations.apply")
          ),
      });
    })
  );
}
