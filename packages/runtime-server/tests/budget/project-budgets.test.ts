import { describe, expect, it } from "@effect/vitest";
import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
  ProjectBudgetBurn,
  SetProjectBudgetCommand,
} from "@recount/domain/budget";
import { ProjectNotFoundError } from "@recount/domain/project";
import * as CalendarMonth from "@recount/kernel/calendar-month";
import { Effect, Schema } from "effect";

import { BudgetQueries } from "#capabilities/budget";

import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  dispatchAsWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const amount = (value: string) =>
  Schema.decodeSync(ProjectBudgetAmountFromString)(value);

const november = CalendarMonth.make("2026-11");

const listProjectBurns = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) => budgetQueries.listProjectBurns)
);

describe("project budgets", () => {
  it.effect("are set, replaced with their renewal and removed", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const project = yield* seedProject({ workspace });
      const retainerProject = yield* seedProject({ workspace });
      const otherProject = yield* seedProject({ workspace });

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAsWorkspaceMember(owner);

      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: project.id,
          budget: ProjectBudget.cases.MonthlyRetainer.make({
            amount: amount("5000"),
            startMonth: november,
          }),
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: project.id,
          budget: ProjectBudget.cases.Fixed.make({
            amount: amount("7500.5"),
          }),
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: retainerProject.id,
          budget: ProjectBudget.cases.Fixed.make({
            amount: amount("4000"),
          }),
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: retainerProject.id,
          budget: ProjectBudget.cases.MonthlyRetainer.make({
            amount: amount("4000"),
            startMonth: november,
          }),
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: otherProject.id,
          budget: ProjectBudget.cases.Fixed.make({
            amount: amount("100"),
          }),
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
        projectBurns.map(({ projectId, budget }) => [
          projectId,
          budget === null
            ? null
            : ProjectBudgetBurn.match(budget, {
                Fixed: ({ amount: budgetAmount }) =>
                  ProjectBudget.cases.Fixed.make({ amount: budgetAmount }),
                UpcomingRetainer: ({ amount: budgetAmount, startMonth }) =>
                  ProjectBudget.cases.MonthlyRetainer.make({
                    amount: budgetAmount,
                    startMonth,
                  }),
                ActiveRetainer: ({ amount: budgetAmount, startMonth }) =>
                  ProjectBudget.cases.MonthlyRetainer.make({
                    amount: budgetAmount,
                    startMonth,
                  }),
              }),
        ])
      );

      expect(budgetByProject).toStrictEqual(
        new Map<typeof project.id, ProjectBudget | null>([
          [
            project.id,
            ProjectBudget.cases.Fixed.make({ amount: amount("7500.5") }),
          ],
          [
            retainerProject.id,
            ProjectBudget.cases.MonthlyRetainer.make({
              amount: amount("4000"),
              startMonth: november,
            }),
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

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const error = yield* dispatchAsWorkspaceMember(owner)(
        SetProjectBudgetCommand.make({
          projectId: otherProject.id,
          budget: ProjectBudget.cases.Fixed.make({
            amount: amount("100"),
          }),
        })
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ProjectNotFoundError({ projectId: otherProject.id })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
