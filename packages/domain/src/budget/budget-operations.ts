import { makeWorkspaceSyncOperation } from "@recount/kernel";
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

      return BudgetOperations.of({
        "budget/SetProjectBudget": yield* makeWorkspaceSyncOperation(
          syncCommands.SetProjectBudgetCommand,
          function* ({ projectId, amount }) {
            yield* projectLookupRepository.getById(projectId);

            if (amount === null) {
              yield* projectBudgetRepository.delete(projectId);

              return null;
            }

            return yield* projectBudgetRepository.upsert(
              ProjectBudget.make({ projectId, amount })
            );
          }
        ),
      });
    })
  );
}
