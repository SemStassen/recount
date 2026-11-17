import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ProjectLookupRepository } from "#project";

import { SetProjectBudgetCommand } from "./commands.ts";
import { ProjectBudgetRepository } from "./project-budget-repository.ts";
import { ProjectBudget } from "./project-budget.ts";

interface BudgetOperationsShape {
  readonly set: CommandOperation<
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
        set: makeCommandOperation(
          SetProjectBudgetCommand,
          workspaceActor,
          Effect.fn("BudgetOperations.set")(function* ({
            input: { projectId, amount },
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
