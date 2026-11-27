import { makeWorkspaceSyncOperation } from "@recount/kernel";
import type { WorkspaceSyncOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import * as syncCommands from "./sync-commands.ts";
import { WorkspaceRepository } from "./workspace-repository.ts";
import { Workspace } from "./workspace.ts";

export class WorkspaceOperations extends Context.Service<
  WorkspaceOperations,
  WorkspaceSyncOperations<typeof syncCommands>
>()("@recount/domain/workspace/WorkspaceOperations") {
  static readonly layer = Layer.effect(
    WorkspaceOperations,
    Effect.gen(function* () {
      const workspaceRepository = yield* WorkspaceRepository;

      return WorkspaceOperations.of({
        "workspace/UpdateWorkspace": yield* makeWorkspaceSyncOperation(
          syncCommands.UpdateWorkspaceCommand,
          function* ({ patch }) {
            const workspace = yield* workspaceRepository.getActorWorkspace;

            return yield* workspaceRepository.update(
              Workspace.make({ ...workspace, ...patch })
            );
          }
        ),
      });
    })
  );
}
