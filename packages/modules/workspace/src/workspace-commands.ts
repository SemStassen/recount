import type { RepositoryError } from "@recount/kernel";
import { Effect, Context, Layer } from "effect";

import { WorkspaceRepository } from "./workspace-repository.service.ts";
import type { Workspace } from "./workspace.entity.ts";
import { createWorkspace, WorkspaceCreate } from "./workspace.entity.ts";

export const CreateWorkspace = {
  Command: WorkspaceCreate,
};

interface WorkspaceCommandsShape {
  readonly create: (
    command: typeof CreateWorkspace.Command.Type
  ) => Effect.Effect<Workspace, RepositoryError.Unexpected>;
}

export class WorkspaceCommands extends Context.Service<
  WorkspaceCommands,
  WorkspaceCommandsShape
>()("@recount/workspace/WorkspaceCommands") {
  static readonly layer = Layer.effect(
    WorkspaceCommands,
    Effect.gen(function* () {
      const workspaceRepo = yield* WorkspaceRepository;

      return WorkspaceCommands.of({
        create: Effect.fn("WorkspaceCommands.create")(function* (command) {
          return yield* workspaceRepo.insert(createWorkspace(command));
        }),
      });
    })
  );
}
