import { describe, expect, it } from "@effect/vitest";
import { HourlyRateTarget } from "@recount/domain/billing";
import { ProjectBudgetBurn, burnTotalsSpent } from "@recount/domain/budget";
import { SpendTarget } from "@recount/domain/spend";
import * as CalendarDate from "@recount/kernel/calendar-date";
import * as CalendarMonth from "@recount/kernel/calendar-month";
import { BigDecimal, DateTime, Duration, Effect } from "effect";
import { TestClock } from "effect/testing";

import { BudgetQueries } from "#capabilities/budget";

import { seedHourlyRate } from "../../seed/hourly-rate.ts";
import { seedProjectBudget } from "../../seed/project-budget.ts";
import { seedProject } from "../../seed/project.ts";
import { seedSpend } from "../../seed/spend.ts";
import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const november = CalendarMonth.make("2026-11");

const listProjectBurns = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) => budgetQueries.listProjectBurns)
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

        const owner = yield* seedUserWithWorkspaceMember({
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
          startMonth: november,
        });

        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.Project.make({
            projectId: retainerProject.id,
          }),
          amount: "100",
        });
        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.Project.make({
            projectId: retainerProject.id,
          }),
          effectiveFrom: CalendarDate.make("2026-12-08"),
          amount: "120",
        });
        yield* seedProjectBudget({
          workspace,
          projectId: retainerProject.id,
          amount: "4000",
          startMonth: november,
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
            start: DateTime.makeUnsafe("2026-12-09T09:00:00Z"),
            end: DateTime.makeUnsafe("2026-12-09T10:00:00Z"),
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

        const projectBurns = yield* listProjectBurns.pipe(
          asWorkspaceMember(owner)
        );

        const activeRetainers = projectBurns.flatMap(({ projectId, budget }) =>
          budget !== null &&
          ProjectBudgetBurn.isAnyOf(["ActiveRetainer"])(budget)
            ? [{ projectId, ...budget }]
            : []
        );

        expect(
          activeRetainers.map((retainer) => ({
            projectId: retainer.projectId,
            amount: BigDecimal.format(retainer.amount),
            periods: [
              ...retainer.finishedPeriods.toReversed(),
              retainer.currentPeriod,
            ].map((retainerPeriod) => ({
              month: retainerPeriod.month,
              trackedDuration: retainerPeriod.total.time.duration,
              spent: BigDecimal.format(burnTotalsSpent(retainerPeriod.total)),
            })),
          }))
        ).toStrictEqual([
          {
            projectId: retainerProject.id,
            amount: "4000",
            periods: [
              {
                month: "2026-11",
                trackedDuration: Duration.hours(2),
                spent: "260",
              },
              {
                month: "2026-12",
                trackedDuration: Duration.hours(4),
                spent: "482",
              },
              {
                month: "2027-01",
                trackedDuration: Duration.zero,
                spent: "0",
              },
            ],
          },
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("are hidden from Members", () =>
    Effect.gen(function* () {
      const workspaceMember = yield* seedUserWithWorkspaceMember({
        workspace: yield* seedWorkspace(),
        role: "member",
      });

      const error = yield* listProjectBurns.pipe(
        asWorkspaceMember(workspaceMember),
        Effect.flip
      );

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
