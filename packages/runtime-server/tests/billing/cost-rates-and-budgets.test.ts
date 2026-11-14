import { describe, expect, it } from "@effect/vitest";
import {
  CostRateTarget,
  HourlyRateAmountFromString,
  ProjectBudgetAmountFromString,
  SetCostRateCommand,
  SetProjectBudgetCommand,
} from "@recount/domain/billing";
import { ProjectNotFoundError } from "@recount/domain/project";
import { WorkspaceMemberNotFoundError } from "@recount/domain/workspace-member";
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

const costRate = (value: string) =>
  Schema.decodeSync(HourlyRateAmountFromString)(value);

const budget = (value: string) =>
  Schema.decodeSync(ProjectBudgetAmountFromString)(value);

const getBilling = BillingQueries.pipe(
  Effect.flatMap((billingQueries) => billingQueries.get)
);

describe("cost rates", () => {
  it.effect("are set, replaced and removed per target", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const pricedMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const workspaceTarget = CostRateTarget.cases.Workspace.make({});

      const memberTarget = CostRateTarget.cases.WorkspaceMember.make({
        workspaceMemberId: pricedMember.activeWorkspaceMember.id,
      });

      const setCostRate = (target: CostRateTarget, value: string | null) =>
        dispatchAs(owner)(
          SetCostRateCommand.make({
            input: { target, amount: value === null ? null : costRate(value) },
          })
        );

      yield* setCostRate(workspaceTarget, "40");
      yield* setCostRate(memberTarget, "55");
      yield* setCostRate(memberTarget, "60");
      yield* setCostRate(workspaceTarget, null);

      const { costRates } = yield* getBilling.pipe(asMember(owner));

      expect(costRates).toStrictEqual([
        { target: memberTarget, amount: costRate("60.00") },
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("cannot target a Workspace Member of another Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "member",
      });

      const workspaceMemberId = otherWorkspaceMember.activeWorkspaceMember.id;

      const error = yield* dispatchAs(owner)(
        SetCostRateCommand.make({
          input: {
            target: CostRateTarget.cases.WorkspaceMember.make({
              workspaceMemberId,
            }),
            amount: costRate("50"),
          },
        })
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new WorkspaceMemberNotFoundError({ workspaceMemberId })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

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
