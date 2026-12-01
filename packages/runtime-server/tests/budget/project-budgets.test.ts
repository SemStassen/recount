import { describe, expect, it } from "@effect/vitest";
import {
  ProjectBudgetAmountFromString,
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

const budget = (value: string) =>
  Schema.decodeSync(ProjectBudgetAmountFromString)(value);

const listProjectBurns = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) => budgetQueries.listProjectBurns)
);

describe("project budgets", () => {
  it.effect("are set, replaced and removed", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const project = yield* seedProject({ workspace });
      const otherProject = yield* seedProject({ workspace });

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAsWorkspaceMember(owner);

      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: project.id,
          amount: budget("5000"),
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: project.id,
          amount: budget("7500.5"),
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: otherProject.id,
          amount: budget("100"),
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          projectId: otherProject.id,
          amount: null,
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
          [project.id, budget("7500.5")],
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
          amount: budget("100"),
        })
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ProjectNotFoundError({ projectId: otherProject.id })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
