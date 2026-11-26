import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ProjectLookupRepository } from "#project/operations";

import { ProjectBudgetRepository } from "./project-budget-repository.ts";
import { ProjectBudget } from "./project-budget.ts";
import { SetProjectBudgetCommand } from "./sync-commands.ts";

interface BudgetOperationsShape {
  readonly setProjectBudget: CommandOperation<
    typeof SetProjectBudgetCommand,
    ProjectBudget | null
  >;
}

export class BudgetOperations extends Context.Service<
  BudgetOperations,
  BudgetOperationsShape
>()("@recount/domain/budget/BudgetOperations") {
  static readonly layer = Layer.effect(
    BudgetOperations,
    Effect.gen(function* () {
      const projectBudgetRepository = yield* ProjectBudgetRepository;
      const projectLookupRepository = yield* ProjectLookupRepository;
      const workspaceActor = yield* WorkspaceActor;

      return BudgetOperations.of({
        setProjectBudget: makeCommandOperation(
          SetProjectBudgetCommand,
          workspaceActor,
          Effect.fn("BudgetOperations.setProjectBudget")(function* ({
            projectId,
            amount,
          }) {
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

export const budgetSyncCommandHandlers = (
  budgetOperations: BudgetOperations["Service"]
) => ({
  "budget/SetProjectBudget": budgetOperations.setProjectBudget,
});
