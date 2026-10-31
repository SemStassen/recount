import type { CommandRejection } from "@recount/kernel";
import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import type { UpdateWorkspaceCommand } from "./commands.ts";
import { WorkspaceRepository } from "./workspace-repository.ts";
import { Workspace } from "./workspace.ts";

interface WorkspaceOperationsShape {
  readonly update: (
    command: UpdateWorkspaceCommand
  ) => Effect.Effect<
    Workspace,
    CommandRejection<typeof UpdateWorkspaceCommand>
  >;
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
        update: Effect.fn("WorkspaceOperations.update")(function* ({
          input: { patch },
        }) {
          return yield* transaction.run(
            Effect.gen(function* () {
              const workspace = yield* workspaceRepository.getByWorkspaceId;

              return yield* workspaceRepository.update(
                Workspace.make({ ...workspace, ...patch })
              );
            })
          );
        }),
      });
    })
  );
}
