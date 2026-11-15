import { describe, expect, it } from "@effect/vitest";
import {
  ProjectBudgetAmountFromString,
  SetProjectBudgetCommand,
} from "@recount/domain/billing";
import { ProjectNotFoundError } from "@recount/domain/project";
import { Effect, Schema } from "effect";

import { BillingQueries } from "#capabilities/billing";

import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asMember,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const budget = (value: string) =>
  Schema.decodeSync(ProjectBudgetAmountFromString)(value);

const getBilling = BillingQueries.pipe(
  Effect.flatMap((billingQueries) => billingQueries.get)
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

      const dispatch = dispatchAs(owner);

      yield* dispatch(
        SetProjectBudgetCommand.make({
          input: { projectId: project.id, amount: budget("5000") },
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          input: { projectId: project.id, amount: budget("7500.50") },
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          input: { projectId: otherProject.id, amount: budget("100") },
        })
      );
      yield* dispatch(
        SetProjectBudgetCommand.make({
          input: { projectId: otherProject.id, amount: null },
        })
      );

      const { projectBudgets } = yield* getBilling.pipe(asMember(owner));

      expect(projectBudgets).toStrictEqual([
        { projectId: project.id, amount: budget("7500.50") },
      ]);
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

      const error = yield* dispatchAs(owner)(
        SetProjectBudgetCommand.make({
          input: { projectId: otherProject.id, amount: budget("100") },
        })
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ProjectNotFoundError({ projectId: otherProject.id })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
