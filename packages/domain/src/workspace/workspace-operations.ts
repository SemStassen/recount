import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { UpdateWorkspaceCommand } from "./commands.ts";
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
      const transaction = yield* Transaction;
      const workspaceActor = yield* WorkspaceActor;

      return WorkspaceOperations.of({
        update: makeCommandOperation(
          UpdateWorkspaceCommand,
          workspaceActor,
          Effect.fn("WorkspaceOperations.update")(function* ({
            input: { patch },
          }) {
            const workspace = yield* workspaceRepository.getActingWorkspace;

            return yield* workspaceRepository.update(
              Workspace.make({ ...workspace, ...patch })
            );
          }, transaction.run)
        ),
      });
    })
  );
}
