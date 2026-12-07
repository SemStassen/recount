import { describe, expect, it } from "@effect/vitest";
import { generateUuid, ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { BigDecimal, DateTime, Duration } from "effect";

import { CurrencyCode, HourlyRateTarget } from "#billing";
import {
  isProjectBudgetOverspent,
  makeBudget,
  projectBurnSpent,
} from "#budget";
import { SpendTarget } from "#spend";

import { makeHourlyRateFixture } from "../../fixtures/hourly-rate.ts";
import { makeProjectBudgetFixture } from "../../fixtures/project-budget.ts";
import { makeSpendFixture } from "../../fixtures/spend.ts";
import { makeTimeEntryFixture } from "../../fixtures/time-entry.ts";

const ratedProject = ProjectId.make(generateUuid());
const unratedProject = ProjectId.make(generateUuid());

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const startedAt = DateTime.makeUnsafe("2026-11-16T09:00:00Z");

const timeEntry = (projectId: ProjectId, duration: Duration.Duration) =>
  makeTimeEntryFixture({
    workspaceMemberId,
    projectId,
    interval: {
      start: startedAt,
      end: DateTime.addDuration(startedAt, duration),
    },
  });

const euro = CurrencyCode.make("EUR");

const timeEntries = [
  timeEntry(ratedProject, Duration.hours(5)),
  timeEntry(ratedProject, Duration.hours(5)),
  timeEntry(unratedProject, Duration.hours(4)),
];

const { projectBurns } = makeBudget({
  currency: euro,
  hourlyRates: [
    makeHourlyRateFixture({
      target: HourlyRateTarget.cases.Project.make({ projectId: ratedProject }),
      amount: "100",
    }),
  ],
  projects: [
    { id: ratedProject, clientId: null },
    { id: unratedProject, clientId: null },
  ],
  projectBudgets: [
    makeProjectBudgetFixture({ projectId: ratedProject, amount: "1300" }),
  ],
  spends: [
    makeSpendFixture({
      target: SpendTarget.cases.Project.make({ projectId: ratedProject }),
      amount: "200",
    }),
    // Split 10 : 4 by the Workspace Member's time on the two Projects.
    makeSpendFixture({
      target: SpendTarget.cases.WorkspaceMember.make({ workspaceMemberId }),
      amount: "140",
    }),
  ],
  timeEntries,
  timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
  now: startedAt,
});

const { format } = BigDecimal;

const projectBurnFor = (projectId: ProjectId) =>
  projectBurns.find((projectBurn) => projectBurn.projectId === projectId);

describe("project burns", () => {
  it("burns a budget with time at the Hourly Rate plus Spend, and spending all of it is not overspent", () => {
    const projectBurn = projectBurnFor(ratedProject);

    expect(
      projectBurn && {
        time: format(projectBurn.time.atHourlyRate),
        exactSpend: format(projectBurn.spend.exact),
        estimatedSpend: format(projectBurn.spend.estimated),
        spent: format(projectBurnSpent(projectBurn)),
        isOverspent: isProjectBudgetOverspent({
          budget: projectBurn.budget?.amount ?? null,
          spent: projectBurnSpent(projectBurn),
        }),
      }
    ).toStrictEqual({
      time: "1000",
      exactSpend: "200",
      estimatedSpend: "100",
      spent: "1300",
      isOverspent: false,
    });
  });

  it("rounds each Time Entry alone, so what it spent equals a report's amount", () => {
    const {
      projectBurns: [projectBurn],
    } = makeBudget({
      currency: CurrencyCode.make("EUR"),
      hourlyRates: [
        makeHourlyRateFixture({
          target: HourlyRateTarget.cases.Workspace.make({}),
          amount: "100",
        }),
      ],
      projects: [{ id: ratedProject, clientId: null }],
      projectBudgets: [],
      spends: [],
      timeEntries: [
        timeEntry(ratedProject, Duration.minutes(7)),
        timeEntry(ratedProject, Duration.minutes(7)),
        timeEntry(ratedProject, Duration.minutes(7)),
      ],
      timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
      now: startedAt,
    });

    // 7 minutes at 100 per hour is 11.666…, which rounds to 11.67 per entry.
    expect(projectBurn && format(projectBurn.time.atHourlyRate)).toBe("35.01");
  });

  it("leaves time without an Hourly Rate out of what a Project spent, but not its Spend", () => {
    const projectBurn = projectBurnFor(unratedProject);

    expect(
      projectBurn && {
        budget: projectBurn.budget,
        trackedHours: Duration.toHours(projectBurn.time.duration),
        time: format(projectBurn.time.atHourlyRate),
        estimatedSpend: format(projectBurn.spend.estimated),
      }
    ).toStrictEqual({
      budget: null,
      trackedHours: 4,
      time: "0",
      estimatedSpend: "40",
    });
  });
});
