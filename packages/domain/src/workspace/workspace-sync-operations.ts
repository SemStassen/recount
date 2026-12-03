import { makeWorkspaceSyncOperation } from "@recount/kernel";
import type { WorkspaceSyncOperationsOf } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import * as syncCommands from "./sync-commands.ts";
import { WorkspaceRepository } from "./workspace-repository.ts";
import { Workspace } from "./workspace.ts";

export class WorkspaceSyncOperations extends Context.Service<
  WorkspaceSyncOperations,
  WorkspaceSyncOperationsOf<typeof syncCommands>
>()("@recount/domain/workspace/WorkspaceSyncOperations") {
  static readonly layer = Layer.effect(
    WorkspaceSyncOperations,
    Effect.gen(function* () {
      const workspaceRepository = yield* WorkspaceRepository;

      return WorkspaceSyncOperations.of({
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
