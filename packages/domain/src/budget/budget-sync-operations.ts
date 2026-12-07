import { makeWorkspaceSyncOperation } from "@recount/kernel";
import type { WorkspaceSyncOperationsOf } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ProjectLookupRepository } from "#project/operations";

import { ProjectBudgetRepository } from "./project-budget-repository.ts";
import { ProjectBudget, ProjectBudgetSpec } from "./project-budget.ts";
import * as syncCommands from "./sync-commands.ts";

export class BudgetSyncOperations extends Context.Service<
  BudgetSyncOperations,
  WorkspaceSyncOperationsOf<typeof syncCommands>
>()("@recount/domain/budget/BudgetSyncOperations") {
  static readonly layer = Layer.effect(
    BudgetSyncOperations,
    Effect.gen(function* () {
      const projectBudgetRepository = yield* ProjectBudgetRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;

      return BudgetSyncOperations.of({
        "budget/SetProjectBudget": yield* makeWorkspaceSyncOperation(
          syncCommands.SetProjectBudgetCommand,
          function* ({ projectId, budget }) {
            yield* projectLookupRepository.getById(projectId);

            if (budget === null) {
              yield* projectBudgetRepository.delete(projectId);

              return null;
            }

            return yield* projectBudgetRepository.upsert(
              ProjectBudgetSpec.match(budget, {
                Fixed: ({ amount }) =>
                  ProjectBudget.cases.Fixed.make({ projectId, amount }),
                MonthlyRetainer: ({ amount, startMonth }) =>
                  ProjectBudget.cases.MonthlyRetainer.make({
                    projectId,
                    amount,
                    startMonth,
                  }),
              })
            );
          }
        ),
      });
    })
  );
}
