import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { UpdateWorkspaceCommand } from "./commands.ts";
import { WorkspaceRepository } from "./workspace-repository.ts";
import { Workspace } from "./workspace.ts";

interface WorkspaceOperationsShape {
  readonly update: (
    command: UpdateWorkspaceCommand
  ) => Effect.Effect<Workspace>;
}

export class WorkspaceOperations extends Context.Service<
  WorkspaceOperations,
  WorkspaceOperationsShape
>()("@recount/domain/WorkspaceOperations") {
  static readonly layer = Layer.effect(
    WorkspaceOperations,
    Effect.gen(function* () {
      const workspaceRepository = yield* WorkspaceRepository;
      const transaction = yield* Transaction;

      return WorkspaceOperations.of({
        update: Effect.fn("WorkspaceOperations.update")(function* ({
          input: { patch },
        }) {
          // The Workspace middleware verified the acting Workspace.
          const workspace = yield* workspaceRepository.getByWorkspaceId.pipe(
            Effect.orDie
          );

          return yield* workspaceRepository.update(
            Workspace.make({ ...workspace, ...patch })
          );
        }, transaction.run),
      });
    })
  );
}
