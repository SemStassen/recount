import { describe, expect, it } from "@effect/vitest";
import {
  ProjectBudgetAmountFromString,
  ProjectBudgetRenewal,
  RetainerFirstDay,
  SetProjectBudgetCommand,
} from "@recount/domain/budget";
import { ProjectNotFoundError } from "@recount/domain/project";
import { Effect, Schema } from "effect";

import { BudgetQueries } from "#capabilities/budget";

import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  dispatchAsWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const amount = (value: string) =>
  Schema.decodeSync(ProjectBudgetAmountFromString)(value);

const oneTotal = ProjectBudgetRenewal.cases.Never.make({});

const everyMonthFromNovember = ProjectBudgetRenewal.cases.Monthly.make({
  retainerFirstDay: RetainerFirstDay.make("2026-11-01"),
});

const listProjectBurns = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) =>
    budgetQueries.get.pipe(Effect.map(({ projectBurns }) => projectBurns))
  )
);

describe("project budgets", () => {
  it.effect("are set, replaced with their renewal and removed", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const project = yield* seedProject({ workspace });
      const retainerProject = yield* seedProject({ workspace });
      const otherProject = yield* seedProject({ workspace });

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAsWorkspaceMember(owner);

      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: project.id,
          budget: { amount: amount("5000"), renewal: everyMonthFromNovember },
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: project.id,
          budget: { amount: amount("7500.5"), renewal: oneTotal },
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: retainerProject.id,
          budget: { amount: amount("4000"), renewal: oneTotal },
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: retainerProject.id,
          budget: { amount: amount("4000"), renewal: everyMonthFromNovember },
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: otherProject.id,
          budget: { amount: amount("100"), renewal: oneTotal },
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: otherProject.id,
          budget: null,
        })
      );

      const projectBurns = yield* listProjectBurns.pipe(
        asWorkspaceMember(owner)
      );

      const budgetByProject = new Map(
        projectBurns.map((projectBurn) => [
          projectBurn.projectId,
          projectBurn.budget,
        ])
      );

      expect(budgetByProject).toStrictEqual(
        new Map([
          [
            project.id,
            {
              projectId: project.id,
              amount: amount("7500.5"),
              renewal: oneTotal,
            },
          ],
          [
            retainerProject.id,
            {
              projectId: retainerProject.id,
              amount: amount("4000"),
              renewal: everyMonthFromNovember,
            },
          ],
          [otherProject.id, null],
        ])
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("cannot target a Project of another Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const otherProject = yield* seedProject({
        workspace: yield* seedWorkspace(),
      });

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const error = yield* dispatchAsWorkspaceMember(owner)(
        SetProjectBudgetCommand.make({
          projectId: otherProject.id,
          budget: { amount: amount("100"), renewal: oneTotal },
        })
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ProjectNotFoundError({ projectId: otherProject.id })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
