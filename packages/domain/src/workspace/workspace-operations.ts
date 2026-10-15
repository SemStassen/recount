import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { WorkspaceNotFoundError } from "./workspace-errors.ts";
import { WorkspaceRepository } from "./workspace-repository.ts";
import { updateWorkspace } from "./workspace.ts";
import type { Workspace, WorkspacePatch } from "./workspace.ts";

interface WorkspaceOperationsShape {
  readonly update: (
    patch: WorkspacePatch
  ) => Effect.Effect<Workspace, WorkspaceNotFoundError>;
}

export class WorkspaceOperations extends Context.Service<
  WorkspaceOperations,
  WorkspaceOperationsShape
>()("@recount/workspace/WorkspaceOperations") {
  static readonly layer = Layer.effect(
    WorkspaceOperations,
    Effect.gen(function* () {
      const workspaceRepository = yield* WorkspaceRepository;
      const transaction = yield* Transaction;

      return WorkspaceOperations.of({
        update: Effect.fn("WorkspaceOperations.update")(function* (patch) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const workspace = yield* workspaceRepository.getByWorkspaceId;

              return yield* workspaceRepository.update(
                updateWorkspace(workspace, patch)
              );
            })
          );
        }),
      });
    })
  );
}
