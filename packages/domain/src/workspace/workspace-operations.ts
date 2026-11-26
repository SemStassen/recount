import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { UpdateWorkspaceCommand } from "./sync-commands.ts";
import { WorkspaceRepository } from "./workspace-repository.ts";
import { Workspace } from "./workspace.ts";

interface WorkspaceOperationsShape {
  readonly update: CommandOperation<typeof UpdateWorkspaceCommand, Workspace>;
}

export class WorkspaceOperations extends Context.Service<
  WorkspaceOperations,
  WorkspaceOperationsShape
>()("@recount/domain/workspace/WorkspaceOperations") {
  static readonly layer = Layer.effect(
    WorkspaceOperations,
    Effect.gen(function* () {
      const workspaceRepository = yield* WorkspaceRepository;
      const workspaceActor = yield* WorkspaceActor;

      return WorkspaceOperations.of({
        update: makeCommandOperation(
          UpdateWorkspaceCommand,
          workspaceActor,
          Effect.fn("WorkspaceOperations.update")(function* ({ patch }) {
            const workspace = yield* workspaceRepository.getActorWorkspace;

            return yield* workspaceRepository.update(
              Workspace.make({ ...workspace, ...patch })
            );
          })
        ),
      });
    })
  );
}

export const workspaceSyncCommandHandlers = (
  workspaceOperations: WorkspaceOperations["Service"]
) => ({
  "workspace/UpdateWorkspace": workspaceOperations.update,
});
