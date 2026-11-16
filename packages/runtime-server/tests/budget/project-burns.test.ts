import { describe, expect, it } from "@effect/vitest";
import { HourlyRateTarget } from "@recount/domain/billing";
import { SpendTarget } from "@recount/domain/spend";
import { BigDecimal, DateTime, Duration, Effect } from "effect";

import { BudgetQueries } from "#capabilities/budget";

import { seedHourlyRate } from "../../seed/hourly-rate.ts";
import { seedProjectBudget } from "../../seed/project-budget.ts";
import { seedProject } from "../../seed/project.ts";
import { seedSpend } from "../../seed/spend.ts";
import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const at = (time: string) => DateTime.makeUnsafe(`2026-11-02T${time}Z`);

const november = {
  start: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
  end: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
};

const listProjectBurns = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) => budgetQueries.listProjectBurns)
);

describe("project burns", () => {
  it.effect(
    "count every Workspace Member's time at the Hourly Rate plus Spend against the budget",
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

        const otherWorkspace = yield* seedWorkspace();

        const otherWorkspaceProject = yield* seedProject({
          workspace: otherWorkspace,
        });

        const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace: otherWorkspace,
          role: "owner",
        });

        yield* seedHourlyRate({
          workspace: otherWorkspace,
          target: HourlyRateTarget.cases.Workspace.make({}),
          amount: "80",
        });
        yield* seedProjectBudget({
          workspace: otherWorkspace,
          project: otherWorkspaceProject,
          amount: "500",
        });
        yield* seedSpend({
          workspace: otherWorkspace,
          target: SpendTarget.cases.Project.make({
            projectId: otherWorkspaceProject.id,
          }),
          period: november,
          amount: "40",
          vendor: "Review tool",
        });

        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.Project.make({
            projectId: project.id,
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
          project: otherWorkspaceProject,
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

        const burns = yield* listProjectBurns.pipe(asWorkspaceMember(owner));

        const summary = burns
          .map((burn) => ({
            projectId: burn.projectId,
            isOverspent: burn.isOverspent,
            timeAmount: BigDecimal.format(burn.timeAmount),
            unpricedDuration: burn.unpricedDuration,
            spend: BigDecimal.format(burn.spend),
            estimatedSpend: BigDecimal.format(burn.estimatedSpend),
            spent: BigDecimal.format(burn.spent),
          }))
          .toSorted((a, b) => a.spent.localeCompare(b.spent));

        expect(summary).toStrictEqual([
          {
            projectId: otherProject.id,
            isOverspent: false,
            timeAmount: "0",
            unpricedDuration: Duration.hours(2),
            spend: "15",
            estimatedSpend: "15",
            spent: "15",
          },
          {
            projectId: project.id,
            isOverspent: true,
            timeAmount: "150",
            unpricedDuration: Duration.zero,
            spend: "75",
            estimatedSpend: "15",
            spent: "225",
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

      const error = yield* listProjectBurns.pipe(
        asWorkspaceMember(member),
        Effect.flip
      );

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
