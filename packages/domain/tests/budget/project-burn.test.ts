import { describe, expect, it } from "@effect/vitest";
import { generateUuid, ProjectId } from "@recount/kernel";
import { BigDecimal, DateTime, Duration, Schema } from "effect";

import {
  CurrencyCode,
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "#billing";
import {
  isProjectBudgetOverspent,
  makeProjectBurns,
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "#budget";

const ratedProject = ProjectId.make(generateUuid());
const unratedProject = ProjectId.make(generateUuid());

const startedAt = DateTime.makeUnsafe("2026-11-16T09:00:00Z");

const timeEntry = (projectId: ProjectId, duration: Duration.Duration) => ({
  projectId,
  startedAt,
  stoppedAt: DateTime.addDuration(startedAt, duration),
});

const projectBurns = makeProjectBurns({
  currency: CurrencyCode.make("EUR"),
  hourlyRates: [
    HourlyRate.make({
      target: HourlyRateTarget.cases.Project.make({ projectId: ratedProject }),
      amount: Schema.decodeSync(HourlyRateAmountFromString)("100"),
    }),
  ],
  projects: [
    { id: ratedProject, clientId: null },
    { id: unratedProject, clientId: null },
  ],
  projectBudgets: [
    ProjectBudget.make({
      projectId: ratedProject,
      amount: Schema.decodeSync(ProjectBudgetAmountFromString)("1000"),
    }),
  ],
  timeEntries: [
    timeEntry(ratedProject, Duration.hours(5)),
    timeEntry(ratedProject, Duration.hours(5)),
    timeEntry(unratedProject, Duration.hours(4)),
  ],
});

const { format } = BigDecimal;

const projectBurnFor = (projectId: ProjectId) =>
  projectBurns.find((projectBurn) => projectBurn.projectId === projectId);

describe(makeProjectBurns, () => {
  it("burns a budget with time at the Hourly Rate, and spending all of it is not overspent", () => {
    const projectBurn = projectBurnFor(ratedProject);

    expect(
      projectBurn && {
        spent: format(projectBurn.spent),
        isOverspent: isProjectBudgetOverspent(projectBurn),
      }
    ).toStrictEqual({
      spent: "1000",
      isOverspent: false,
    });
  });

  it("rounds each Time Entry alone, so what it spent equals a report's amount", () => {
    const [projectBurn] = makeProjectBurns({
      currency: CurrencyCode.make("EUR"),
      hourlyRates: [
        HourlyRate.make({
          target: HourlyRateTarget.cases.Workspace.make({}),
          amount: Schema.decodeSync(HourlyRateAmountFromString)("100"),
        }),
      ],
      projects: [{ id: ratedProject, clientId: null }],
      projectBudgets: [],
      timeEntries: [
        timeEntry(ratedProject, Duration.minutes(7)),
        timeEntry(ratedProject, Duration.minutes(7)),
        timeEntry(ratedProject, Duration.minutes(7)),
      ],
    });

    // 7 minutes at 100 per hour is 11.666…, which rounds to 11.67 per entry.
    expect(projectBurn && format(projectBurn.spent)).toBe("35.01");
  });

  it("leaves time without an Hourly Rate out of what a Project spent", () => {
    const projectBurn = projectBurnFor(unratedProject);

    expect(
      projectBurn && {
        budget: projectBurn.budget,
        trackedHours: Duration.toHours(projectBurn.trackedDuration),
        spent: format(projectBurn.spent),
        isOverspent: isProjectBudgetOverspent(projectBurn),
      }
    ).toStrictEqual({
      budget: null,
      trackedHours: 4,
      spent: "0",
      isOverspent: false,
    });
  });
});
