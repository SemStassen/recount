import { makeWorkspaceSyncOperation, WorkspaceActor } from "@recount/kernel";
import type { WorkspaceSyncOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ProjectLookupRepository } from "#project/operations";

import { ProjectBudgetRepository } from "./project-budget-repository.ts";
import { ProjectBudget } from "./project-budget.ts";
import * as syncCommands from "./sync-commands.ts";

export class BudgetOperations extends Context.Service<
  BudgetOperations,
  WorkspaceSyncOperations<typeof syncCommands>
>()("@recount/domain/budget/BudgetOperations") {
  static readonly layer = Layer.effect(
    BudgetOperations,
    Effect.gen(function* () {
      const projectBudgetRepository = yield* ProjectBudgetRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;
      const workspaceActor = yield* WorkspaceActor;

      return BudgetOperations.of({
        "budget/SetProjectBudget": makeWorkspaceSyncOperation(
          syncCommands.SetProjectBudgetCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ projectId, amount }) {
            yield* projectLookupRepository.getById(projectId);

            if (amount === null) {
              yield* projectBudgetRepository.delete(projectId);

              return null;
            }

            return yield* projectBudgetRepository.upsert(
              ProjectBudget.make({ projectId, amount })
            );
          })
        ),
      });
    })
  );
}
