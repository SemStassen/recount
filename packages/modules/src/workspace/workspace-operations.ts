import {
  AuthorizationError,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { RepositoryError, TransactionError } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { WorkspacePolicy } from "./policy.ts";
import type { WorkspaceNotFoundError } from "./workspace-errors.ts";
import { WorkspaceRepository } from "./workspace-repository.ts";
import { updateWorkspace } from "./workspace.ts";
import type { Workspace, WorkspacePatch } from "./workspace.ts";

interface WorkspaceOperationsShape {
  readonly update: (
    patch: WorkspacePatch
  ) => Effect.Effect<
    Workspace,
    | AuthorizationError
    | WorkspaceNotFoundError
    | RepositoryError.Unexpected
    | TransactionError
  >;
}

export class WorkspaceOperations extends Context.Service<
  WorkspaceOperations,
  WorkspaceOperationsShape
>()("@recount/workspace/WorkspaceOperations") {
  static readonly layer = Layer.effect(
    WorkspaceOperations,
    Effect.gen(function* () {
      const actor = yield* WorkspaceActor;
      const workspaceRepo = yield* WorkspaceRepository;
      const transaction = yield* Transaction;

      return WorkspaceOperations.of({
        update: Effect.fn("WorkspaceOperations.update")(function* (patch) {
          if (!WorkspacePolicy.canUpdateWorkspace(actor)) {
            return yield* new AuthorizationError();
          }

          return yield* transaction.run(
            Effect.gen(function* () {
              const workspace = yield* workspaceRepo.get;

              return yield* workspaceRepo.update(
                updateWorkspace(workspace, patch)
              );
            })
          );
        }),
      });
    })
  );
}
