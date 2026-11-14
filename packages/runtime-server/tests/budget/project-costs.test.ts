import { describe, expect, it } from "@effect/vitest";
import { CostRateTarget } from "@recount/domain/billing";
import { SpendTarget } from "@recount/domain/spend";
import { BigDecimal, DateTime, Duration, Effect } from "effect";

import { BudgetQueries } from "#capabilities/budget";

import { seedCostRate } from "../../seed/cost-rate.ts";
import { seedProjectBudget } from "../../seed/project-budget.ts";
import { seedProject } from "../../seed/project.ts";
import { seedSpend } from "../../seed/spend.ts";
import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const at = (time: string) => DateTime.makeUnsafe(`2026-11-02T${time}Z`);

const november = {
  start: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
  end: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
};

const listProjectCosts = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) => budgetQueries.listProjectCosts)
);

describe("project costs", () => {
  it.effect(
    "burn every Workspace Member's time at cost plus Spend against the budget",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();
        const project = yield* seedProject({ workspace });
        const otherProject = yield* seedProject({ workspace });

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const teamMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace: yield* seedWorkspace(),
          role: "owner",
        });

        yield* seedCostRate({
          workspace,
          target: CostRateTarget.cases.WorkspaceMember.make({
            workspaceMemberId: teamMember.activeWorkspaceMember.id,
          }),
          amount: "50",
        });
        yield* seedProjectBudget({ workspace, project, amount: "150" });

        yield* seedTimeEntry({
          member: teamMember,
          project,
          startedAt: at("09:00:00"),
          stoppedAt: at("11:00:00"),
        });
        yield* seedTimeEntry({
          member: teamMember,
          project: otherProject,
          startedAt: at("12:00:00"),
          stoppedAt: at("14:00:00"),
        });
        yield* seedTimeEntry({
          member: owner,
          project,
          startedAt: at("09:00:00"),
          stoppedAt: at("10:00:00"),
        });
        yield* seedTimeEntry({
          member: otherWorkspaceMember,
          startedAt: at("09:00:00"),
          stoppedAt: at("17:00:00"),
        });

        yield* seedSpend({
          workspace,
          target: SpendTarget.cases.Project.make({ projectId: project.id }),
          period: november,
          amount: "60",
          vendor: "Review tool",
        });
        yield* seedSpend({
          workspace,
          target: SpendTarget.cases.WorkspaceMember.make({
            workspaceMemberId: teamMember.activeWorkspaceMember.id,
          }),
          period: november,
          amount: "30",
          vendor: "Agent seat",
        });

        const costs = yield* listProjectCosts.pipe(asMember(owner));

        const summary = costs
          .map((cost) => ({
            projectId: cost.projectId,
            health: cost.budget?.health ?? null,
            timeCost: BigDecimal.format(cost.timeCost),
            uncostedDuration: cost.uncostedDuration,
            spend: BigDecimal.format(cost.spend),
            estimatedSpend: BigDecimal.format(cost.estimatedSpend),
            spent: BigDecimal.format(cost.spent),
          }))
          .toSorted((a, b) => a.spent.localeCompare(b.spent));

        expect(summary).toStrictEqual([
          {
            projectId: otherProject.id,
            health: null,
            timeCost: "100",
            uncostedDuration: Duration.zero,
            spend: "15",
            estimatedSpend: "15",
            spent: "115",
          },
          {
            projectId: project.id,
            health: "overspent",
            timeCost: "100",
            uncostedDuration: Duration.hours(1),
            spend: "75",
            estimatedSpend: "15",
            spent: "175",
          },
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("are hidden from Members", () =>
    Effect.gen(function* () {
      const member = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "member",
      });

      const error = yield* listProjectCosts.pipe(asMember(member), Effect.flip);

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
