import type { AuthorizationError, CommandRejection } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ActivityOperations } from "#activity";
import { ClientOperations } from "#client";
import { ProjectOperations } from "#project";
import { TimeTrackingOperations } from "#time-tracking";
import { WorkspaceOperations } from "#workspace";
import { WorkspaceMemberOperations } from "#workspace-member";

import { WorkspaceCommand } from "./workspace-command.ts";

/** What a Workspace Command can fail with: its declared rejections and authorization. */
export type WorkspaceCommandFailure<Command extends WorkspaceCommand> =
  | CommandRejection<(typeof WorkspaceCommand.cases)[Command["_tag"]]>
  | AuthorizationError;

/**
 * One Operation for each Workspace Command. A handler may fail only with the rejections its
 * Command declares, so a Command that under-declares does not compile.
 */
type CommandHandlers = {
  readonly [Tag in WorkspaceCommand["_tag"]]: (
    command: Extract<WorkspaceCommand, { readonly _tag: Tag }>
  ) => Effect.Effect<
    unknown,
    WorkspaceCommandFailure<Extract<WorkspaceCommand, { readonly _tag: Tag }>>
  >;
};

interface WorkspaceCommandOperationsShape {
  readonly apply: <Command extends WorkspaceCommand>(
    command: Command
  ) => Effect.Effect<unknown, WorkspaceCommandFailure<Command>>;
}

/** Applies a Workspace Command with the Operation that owns it, on the server or on a client. */
export class WorkspaceCommandOperations extends Context.Service<
  WorkspaceCommandOperations,
  WorkspaceCommandOperationsShape
>()("@recount/sync/WorkspaceCommandOperations") {
  static readonly layer = Layer.effect(
    WorkspaceCommandOperations,
    Effect.gen(function* () {
      const activityOperations = yield* ActivityOperations;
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
      };

      return WorkspaceCommandOperations.of({
        apply: (command) => WorkspaceCommand.match(command, handlers),
      });
    })
  );
}
