import { describe, expect, it } from "@effect/vitest";
import {
  generateUuid,
  ProjectId,
  SpendId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { BigDecimal, DateTime, Duration, Schema } from "effect";

import {
  CurrencyCode,
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
  MoneyAmountFromString,
} from "#billing";
import {
  isProjectBudgetOverspent,
  makeProjectBurns,
  ProjectBudget,
  ProjectBudgetAmountFromString,
  projectBurnSpent,
} from "#budget";
import { allocateSpend, Spend, SpendTarget } from "#spend";

const ratedProject = ProjectId.make(generateUuid());
const unratedProject = ProjectId.make(generateUuid());

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const startedAt = DateTime.makeUnsafe("2026-11-16T09:00:00Z");

const timeEntry = (projectId: ProjectId, duration: Duration.Duration) => ({
  workspaceMemberId,
  projectId,
  startedAt,
  stoppedAt: DateTime.addDuration(startedAt, duration),
});

const spend = (target: SpendTarget, amount: string) =>
  Spend.make({
    id: SpendId.make(generateUuid()),
    target,
    period: {
      start: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
      end: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
    },
    amount: Schema.decodeSync(MoneyAmountFromString)(amount),
    vendor: Spend.fields.vendor.make("Anthropic"),
  });

const euro = CurrencyCode.make("EUR");

const timeEntries = [
  timeEntry(ratedProject, Duration.hours(5)),
  timeEntry(ratedProject, Duration.hours(5)),
  timeEntry(unratedProject, Duration.hours(4)),
];

const projectBurns = makeProjectBurns({
  currency: euro,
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
      amount: Schema.decodeSync(ProjectBudgetAmountFromString)("1300"),
    }),
  ],
  spendShares: [
    spend(SpendTarget.cases.Project.make({ projectId: ratedProject }), "200"),
    // Split 10 : 4 by the Workspace Member's time on the two Projects.
    spend(SpendTarget.cases.WorkspaceMember.make({ workspaceMemberId }), "140"),
  ].flatMap(
    (spendToSplit) => allocateSpend(spendToSplit, timeEntries, euro).shares
  ),
  timeEntries,
});

const { format } = BigDecimal;

const projectBurnFor = (projectId: ProjectId) =>
  projectBurns.find((projectBurn) => projectBurn.projectId === projectId);

describe(makeProjectBurns, () => {
  it("burns a budget with time at the Hourly Rate plus Spend, and spending all of it is not overspent", () => {
    const projectBurn = projectBurnFor(ratedProject);

    expect(
      projectBurn && {
        timeAtHourlyRate: format(projectBurn.timeAtHourlyRate),
        spend: format(projectBurn.spend),
        estimatedSpend: format(projectBurn.estimatedSpend),
        spent: format(projectBurnSpent(projectBurn)),
        isOverspent: isProjectBudgetOverspent({
          budget: projectBurn.budget,
          spent: projectBurnSpent(projectBurn),
        }),
      }
    ).toStrictEqual({
      timeAtHourlyRate: "1000",
      spend: "300",
      estimatedSpend: "100",
      spent: "1300",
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
      spendShares: [],
      timeEntries: [
        timeEntry(ratedProject, Duration.minutes(7)),
        timeEntry(ratedProject, Duration.minutes(7)),
        timeEntry(ratedProject, Duration.minutes(7)),
      ],
    });

    // 7 minutes at 100 per hour is 11.666…, which rounds to 11.67 per entry.
    expect(projectBurn && format(projectBurn.timeAtHourlyRate)).toBe("35.01");
  });

  it("leaves time without an Hourly Rate out of what a Project spent, but not its Spend", () => {
    const projectBurn = projectBurnFor(unratedProject);

    expect(
      projectBurn && {
        budget: projectBurn.budget,
        trackedHours: Duration.toHours(projectBurn.trackedDuration),
        timeAtHourlyRate: format(projectBurn.timeAtHourlyRate),
        spend: format(projectBurn.spend),
      }
    ).toStrictEqual({
      budget: null,
      trackedHours: 4,
      timeAtHourlyRate: "0",
      spend: "40",
    });
  });
});
