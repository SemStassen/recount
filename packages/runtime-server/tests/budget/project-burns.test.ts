import { describe, expect, it } from "@effect/vitest";
import { HourlyRateTarget } from "@recount/domain/billing";
import { isProjectBudgetOverspent } from "@recount/domain/budget";
import { BigDecimal, DateTime, Duration, Effect } from "effect";

import { BudgetQueries } from "#capabilities/budget";

import { seedClient } from "../../seed/client.ts";
import { seedHourlyRate } from "../../seed/hourly-rate.ts";
import { seedProjectBudget } from "../../seed/project-budget.ts";
import { seedProject } from "../../seed/project.ts";
import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const at = (time: string) => DateTime.makeUnsafe(`2026-11-02T${time}Z`);

const listProjectBurns = BudgetQueries.pipe(
  Effect.flatMap((budgetQueries) => budgetQueries.listProjectBurns)
);

describe("project burns", () => {
  it.effect(
    "count every Workspace Member's time at the effective Hourly Rate, for every Project",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();
        const project = yield* seedProject({ workspace });
        const otherProject = yield* seedProject({ workspace });
        const client = yield* seedClient({ workspace });
        const clientProject = yield* seedProject({ workspace, client });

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

        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.Project.make({
            projectId: project.id,
          }),
          amount: "50",
        });
        yield* seedProjectBudget({ workspace, project, amount: "120" });
        yield* seedHourlyRate({
          workspace,
          target: HourlyRateTarget.cases.Client.make({ clientId: client.id }),
          amount: "40",
        });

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
          member: teamMember,
          project: clientProject,
          startedAt: at("15:00:00"),
          stoppedAt: at("16:00:00"),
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

        const projectBurns = yield* listProjectBurns.pipe(
          asWorkspaceMember(owner)
        );

        const summary = projectBurns
          .map((projectBurn) => ({
            projectId: projectBurn.projectId,
            isOverspent: isProjectBudgetOverspent(projectBurn),
            trackedDuration: projectBurn.trackedDuration,
            spent: BigDecimal.format(projectBurn.spent),
          }))
          .toSorted((a, b) => a.projectId.localeCompare(b.projectId));

        expect(summary).toStrictEqual(
          [
            {
              projectId: otherProject.id,
              isOverspent: false,
              trackedDuration: Duration.hours(2),
              spent: "0",
            },
            {
              projectId: project.id,
              isOverspent: true,
              trackedDuration: Duration.hours(3),
              spent: "150",
            },
            {
              projectId: clientProject.id,
              isOverspent: false,
              trackedDuration: Duration.hours(1),
              spent: "40",
            },
          ].toSorted((a, b) => a.projectId.localeCompare(b.projectId))
        );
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
