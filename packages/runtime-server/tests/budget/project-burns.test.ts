import { describe, expect, it } from "@effect/vitest";
import { HourlyRateTarget } from "@recount/domain/billing";
import {
  isProjectBudgetOverspent,
  ProjectBudgetBurn,
  burnTotalsSpent,
} from "@recount/domain/budget";
import { SpendTarget, SpendVendor } from "@recount/domain/spend";
import { CalendarDate } from "@recount/kernel";
import { BigDecimal, DateTime, Duration, Effect } from "effect";

import { BudgetQueries } from "#capabilities/budget";

import { seedClient } from "../../seed/client.ts";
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

const testDayAt = (time: string) => DateTime.makeUnsafe(`2026-11-02T${time}Z`);

const november = {
  firstDay: CalendarDate.make("2026-11-01"),
  lastDay: CalendarDate.make("2026-11-30"),
};

const listProjectBurns = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) => budgetQueries.listProjectBurns)
);

describe("project burns", () => {
  it.effect(
    "value each day's time at the rate in effect, including an override clear",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();
        const client = yield* seedClient({ workspace });
        const project = yield* seedProject({ workspace, clientId: client.id });

        const owner = yield* seedUserWithWorkspaceMember({
          workspace,
          role: "owner",
        });

        const workspaceTarget = HourlyRateTarget.cases.Workspace.make({});

        const clientTarget = HourlyRateTarget.cases.Client.make({
          clientId: client.id,
        });

        const projectTarget = HourlyRateTarget.cases.Project.make({
          projectId: project.id,
        });

        yield* seedHourlyRate({
          workspace,
          target: workspaceTarget,
          amount: "30",
        });
        yield* seedHourlyRate({
          workspace,
          target: clientTarget,
          amount: "40",
        });
        yield* seedHourlyRate({
          workspace,
          target: projectTarget,
          amount: "50",
        });
        yield* seedHourlyRate({
          workspace,
          target: projectTarget,
          effectiveFrom: CalendarDate.make("2026-11-10"),
          amount: "60",
        });
        yield* seedHourlyRate({
          workspace,
          target: projectTarget,
          effectiveFrom: CalendarDate.make("2026-11-20"),
          amount: null,
        });

        for (const day of ["2026-11-02", "2026-11-12", "2026-11-22"]) {
          yield* seedTimeEntry({
            workspaceMember: owner,
            projectId: project.id,
            interval: {
              start: DateTime.makeUnsafe(`${day}T09:00:00Z`),
              end: DateTime.makeUnsafe(`${day}T10:00:00Z`),
            },
          });
        }

        const projectBurns = yield* listProjectBurns.pipe(
          asWorkspaceMember(owner)
        );

        const projectBurn = projectBurns.find(
          ({ projectId }) => projectId === project.id
        );

        expect(projectBurn).toBeDefined();
        expect(
          projectBurn === undefined
            ? null
            : BigDecimal.format(projectBurn.total.time.atHourlyRate)
        ).toBe("150");
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "count every Workspace Member's time at the effective Hourly Rate plus Spend, for every Project",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();
        const project = yield* seedProject({ workspace });
        const otherProject = yield* seedProject({ workspace });
        const client = yield* seedClient({ workspace });

        const clientProject = yield* seedProject({
          workspace,
          clientId: client.id,
        });

        const owner = yield* seedUserWithWorkspaceMember({
          workspace,
          role: "owner",
        });

        const workspaceMember = yield* seedUserWithWorkspaceMember({
          workspace,
          role: "member",
        });

        const otherWorkspace = yield* seedWorkspace();

        const otherWorkspaceProject = yield* seedProject({
          workspace: otherWorkspace,
        });

        const otherWorkspaceMember = yield* seedUserWithWorkspaceMember({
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
          projectId: otherWorkspaceProject.id,
          amount: "500",
        });
        yield* seedSpend({
          workspace: otherWorkspace,
          target: SpendTarget.cases.Project.make({
            projectId: otherWorkspaceProject.id,
          }),
          period: november,
          amount: "40",
          vendor: SpendVendor.make("Review tool"),
        });

        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.Project.make({
            projectId: project.id,
          }),
          amount: "50",
        });
        yield* seedProjectBudget({
          workspace,
          projectId: project.id,
          amount: "120",
        });
        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.Client.make({ clientId: client.id }),
          amount: "40",
        });

        yield* seedTimeEntry({
          workspaceMember,
          projectId: project.id,
          interval: {
            start: testDayAt("09:00:00"),
            end: testDayAt("11:00:00"),
          },
        });
        yield* seedTimeEntry({
          workspaceMember,
          projectId: otherProject.id,
          interval: {
            start: testDayAt("12:00:00"),
            end: testDayAt("14:00:00"),
          },
        });
        yield* seedTimeEntry({
          workspaceMember,
          projectId: clientProject.id,
          interval: {
            start: testDayAt("15:00:00"),
            end: testDayAt("16:00:00"),
          },
        });
        yield* seedTimeEntry({
          workspaceMember: owner,
          projectId: project.id,
          interval: {
            start: testDayAt("09:00:00"),
            end: testDayAt("10:00:00"),
          },
        });
        yield* seedTimeEntry({
          workspaceMember: otherWorkspaceMember,
          projectId: otherWorkspaceProject.id,
          interval: {
            start: testDayAt("09:00:00"),
            end: testDayAt("17:00:00"),
          },
        });

        yield* seedSpend({
          workspace,
          target: SpendTarget.cases.Project.make({ projectId: project.id }),
          period: november,
          amount: "60",
          vendor: SpendVendor.make("Review tool"),
        });
        // Split 2 : 2 : 1 by the Workspace Member's time on three Projects.
        yield* seedSpend({
          workspace,
          target: SpendTarget.cases.WorkspaceMember.make({
            workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
          }),
          period: november,
          amount: "30",
          vendor: SpendVendor.make("Agent seat"),
        });

        const projectBurns = yield* listProjectBurns.pipe(
          asWorkspaceMember(owner)
        );

        const summary = projectBurns
          .map((projectBurn) => ({
            projectId: projectBurn.projectId,
            isOverspent:
              projectBurn.budget === null
                ? false
                : ProjectBudgetBurn.match(projectBurn.budget, {
                    UpcomingRetainer: () => false,
                    Fixed: ({ amount }) =>
                      isProjectBudgetOverspent({
                        budget: amount,
                        spent: burnTotalsSpent(projectBurn.total),
                      }),
                    ActiveRetainer: ({ amount, currentPeriod }) =>
                      isProjectBudgetOverspent({
                        budget: amount,
                        spent: burnTotalsSpent(currentPeriod.total),
                      }),
                  }),
            trackedDuration: projectBurn.total.time.duration,
            time: BigDecimal.format(projectBurn.total.time.atHourlyRate),
            exactSpend: BigDecimal.format(projectBurn.total.spend.exact),
            estimatedSpend: BigDecimal.format(
              projectBurn.total.spend.estimated
            ),
          }))
          .toSorted((a, b) => a.projectId.localeCompare(b.projectId));

        expect(summary).toStrictEqual(
          [
            {
              projectId: otherProject.id,
              isOverspent: false,
              trackedDuration: Duration.hours(2),
              time: "0",
              exactSpend: "0",
              estimatedSpend: "12",
            },
            {
              projectId: project.id,
              isOverspent: true,
              trackedDuration: Duration.hours(3),
              time: "150",
              exactSpend: "60",
              estimatedSpend: "12",
            },
            {
              projectId: clientProject.id,
              isOverspent: false,
              trackedDuration: Duration.hours(1),
              time: "40",
              exactSpend: "0",
              estimatedSpend: "6",
            },
          ].toSorted((a, b) => a.projectId.localeCompare(b.projectId))
        );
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
