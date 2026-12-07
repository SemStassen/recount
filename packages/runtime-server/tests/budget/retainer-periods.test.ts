import { describe, expect, it } from "@effect/vitest";
import { HourlyRateTarget } from "@recount/domain/billing";
import {
  ProjectBudgetRenewal,
  projectBurnSpent,
  RetainerFirstDay,
} from "@recount/domain/budget";
import { SpendTarget } from "@recount/domain/spend";
import { CalendarDate } from "@recount/kernel";
import { BigDecimal, DateTime, Duration, Effect } from "effect";
import { TestClock } from "effect/testing";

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

const everyMonthFromNovember = ProjectBudgetRenewal.cases.Monthly.make({
  retainerFirstDay: RetainerFirstDay.make("2026-11-01"),
});

const listRetainerPeriods = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) =>
    budgetQueries.get.pipe(Effect.map(({ retainerPeriods }) => retainerPeriods))
  )
);

describe("retainer periods", () => {
  it.effect(
    "run from a Retainer's first month to this month in the Workspace Time Zone, for its own Workspace",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace({
          timeZone: "Europe/Amsterdam",
        });

        const retainerProject = yield* seedProject({ workspace });
        const oneTotalProject = yield* seedProject({ workspace });

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const otherWorkspace = yield* seedWorkspace();

        const otherWorkspaceProject = yield* seedProject({
          workspace: otherWorkspace,
        });

        yield* seedProjectBudget({
          workspace: otherWorkspace,
          projectId: otherWorkspaceProject.id,
          amount: "500",
          renewal: everyMonthFromNovember,
        });

        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.Workspace.make({}),
          amount: "100",
        });
        yield* seedProjectBudget({
          workspace,
          projectId: retainerProject.id,
          amount: "4000",
          renewal: everyMonthFromNovember,
        });
        yield* seedProjectBudget({
          workspace,
          projectId: oneTotalProject.id,
          amount: "9000",
        });

        // 23:30 UTC on October 31 is 00:30 on November 1 in Amsterdam.
        yield* seedTimeEntry({
          workspaceMember: owner,
          projectId: retainerProject.id,
          interval: {
            start: DateTime.makeUnsafe("2026-10-31T23:30:00Z"),
            end: DateTime.makeUnsafe("2026-11-01T01:30:00Z"),
          },
        });
        yield* seedTimeEntry({
          workspaceMember: owner,
          projectId: retainerProject.id,
          interval: {
            start: DateTime.makeUnsafe("2026-12-07T09:00:00Z"),
            end: DateTime.makeUnsafe("2026-12-07T12:00:00Z"),
          },
        });
        // 61 days: 30 in November and 31 in December.
        yield* seedSpend({
          workspace,
          target: SpendTarget.cases.Project.make({
            projectId: retainerProject.id,
          }),
          period: {
            firstDay: CalendarDate.make("2026-11-01"),
            lastDay: CalendarDate.make("2026-12-31"),
          },
          amount: "122",
        });

        // 23:30 UTC on December 31 is January 1 in Amsterdam.
        yield* TestClock.setTime(
          DateTime.toEpochMillis(DateTime.makeUnsafe("2026-12-31T23:30:00Z"))
        );

        const retainerPeriods = yield* listRetainerPeriods.pipe(
          asWorkspaceMember(owner)
        );

        expect(
          retainerPeriods.map((retainerPeriod) => ({
            projectId: retainerPeriod.projectId,
            firstDay: retainerPeriod.firstDay,
            lastDay: retainerPeriod.lastDay,
            amount: BigDecimal.format(retainerPeriod.amount),
            trackedDuration: retainerPeriod.time.duration,
            spent: BigDecimal.format(projectBurnSpent(retainerPeriod)),
          }))
        ).toStrictEqual([
          {
            projectId: retainerProject.id,
            firstDay: "2026-11-01",
            lastDay: "2026-11-30",
            amount: "4000",
            trackedDuration: Duration.hours(2),
            spent: "260",
          },
          {
            projectId: retainerProject.id,
            firstDay: "2026-12-01",
            lastDay: "2026-12-31",
            amount: "4000",
            trackedDuration: Duration.hours(3),
            spent: "362",
          },
          {
            projectId: retainerProject.id,
            firstDay: "2027-01-01",
            lastDay: "2027-01-31",
            amount: "4000",
            trackedDuration: Duration.zero,
            spent: "0",
          },
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("are hidden from Members", () =>
    Effect.gen(function* () {
      const workspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "member",
      });

      const error = yield* listRetainerPeriods.pipe(
        asWorkspaceMember(workspaceMember),
        Effect.flip
      );

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
