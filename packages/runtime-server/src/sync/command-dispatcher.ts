import { ActivityOperations } from "@recount/domain/activity";
import { BillingOperations } from "@recount/domain/billing";
import { ClientOperations } from "@recount/domain/client";
import {
  planSaveProjectSettings,
  SaveProjectSettingsPart,
} from "@recount/domain/compositions";
import { ProjectOperations } from "@recount/domain/project";
import { WorkspaceCommand } from "@recount/domain/sync";
import type { WorkspaceCommandError } from "@recount/domain/sync";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { WorkspaceOperations } from "@recount/domain/workspace";
import { WorkspaceMemberOperations } from "@recount/domain/workspace-member";
import { Transaction } from "@recount/kernel";
import type { AuthorizationError, CommandRejection } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import { CommandLogRepository } from "./command-log-repository.ts";

interface CommandReceipt {
  readonly seq: number;
  readonly isDuplicate: boolean;
}

/**
 * One handler for each Workspace Command. A handler may fail only with the rejections its Command
 * declares, so a Command that under-declares does not compile.
 */
type CommandHandlers = {
  readonly [Tag in WorkspaceCommand["_tag"]]: (
    command: Extract<WorkspaceCommand, { readonly _tag: Tag }>
  ) => Effect.Effect<
    unknown,
    CommandRejection<(typeof WorkspaceCommand.cases)[Tag]> | AuthorizationError
  >;
};

interface CommandDispatcherShape {
  /**
   * Applies a Command and appends it to the Command Log in one transaction. A Command that is
   * already in the log does not run again.
   */
  readonly dispatch: (
    command: WorkspaceCommand
  ) => Effect.Effect<CommandReceipt, WorkspaceCommandError>;
}

/** The one place that maps each Workspace Command to the Operation that owns it. */
export class CommandDispatcher extends Context.Service<
  CommandDispatcher,
  CommandDispatcherShape
>()("@recount/runtime-server/CommandDispatcher") {
  static readonly layer = Layer.effect(
    CommandDispatcher,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const commandLogRepository = yield* CommandLogRepository;
      const activityOperations = yield* ActivityOperations;
      const billingOperations = yield* BillingOperations;
      const clientOperations = yield* ClientOperations;
      const projectOperations = yield* ProjectOperations;
      const timeTrackingOperations = yield* TimeTrackingOperations;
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
        "time-tracking/StartTimer": timeTrackingOperations.startTimer,
        "time-tracking/StopTimer": timeTrackingOperations.stopTimer,
        "time-tracking/CreateCompletedTimeEntry":
          timeTrackingOperations.createCompletedTimeEntry,
        "time-tracking/UpdateCompletedTimeEntry":
          timeTrackingOperations.updateCompletedTimeEntry,
        "time-tracking/DeleteTimeEntry": timeTrackingOperations.deleteTimeEntry,
        "workspace/UpdateWorkspace": workspaceOperations.update,
        "workspace-member/UpdateSelfWorkspaceMember":
          workspaceMemberOperations.updateSelf,
        // The owners run in plan order. The first failure rolls back all of them.
        "compositions/SaveProjectSettings": (composition) =>
          Effect.forEach(
            planSaveProjectSettings(composition),
            (part) =>
              SaveProjectSettingsPart.match(part, {
                "project/UpdateProject": handlers["project/UpdateProject"],
                "billing/SetHourlyRate": handlers["billing/SetHourlyRate"],
              }),
            { concurrency: 1, discard: true }
          ),
      };

      const execute = (
        command: WorkspaceCommand
      ): Effect.Effect<unknown, WorkspaceCommandError> =>
        WorkspaceCommand.match(command, handlers);

      return CommandDispatcher.of({
        dispatch: Effect.fn("CommandDispatcher.dispatch")(function* (command) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const seq = yield* commandLogRepository.insert(command);

              if (Option.isNone(seq)) {
                return {
                  seq: yield* commandLogRepository.getSeq(command.commandId),
                  isDuplicate: true,
                };
              }

              yield* execute(command);

              return { seq: seq.value, isDuplicate: false };
            })
          );
        }),
      });
    })
  );
}
