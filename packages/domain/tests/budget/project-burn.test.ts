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
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "#billing";
import { makeProjectBurns } from "#budget";
import { Spend, SpendTarget } from "#spend";

const ratedProject = ProjectId.make(generateUuid());
const unratedProject = ProjectId.make(generateUuid());

const spend = (target: SpendTarget, amount: string) => ({
  ...Spend.make({
    id: SpendId.make(generateUuid()),
    target,
    period: {
      start: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
      end: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
    },
    amount: Schema.decodeSync(MoneyAmountFromString)(amount),
    vendor: Spend.fields.vendor.make("Anthropic"),
  }),
  memberTime: [
    { projectId: ratedProject, duration: Duration.hours(3) },
    { projectId: unratedProject, duration: Duration.hours(1) },
  ],
});

const burns = makeProjectBurns({
  currency: CurrencyCode.make("EUR"),
  hourlyRates: [
    HourlyRate.make({
      target: HourlyRateTarget.cases.Project.make({ projectId: ratedProject }),
      amount: Schema.decodeSync(HourlyRateAmountFromString)("100"),
    }),
  ],
  projectBudgets: [
    ProjectBudget.make({
      projectId: ratedProject,
      amount: Schema.decodeSync(ProjectBudgetAmountFromString)("1200"),
    }),
  ],
  projectTime: [
    { projectId: ratedProject, clientId: null, duration: Duration.hours(10) },
    { projectId: unratedProject, clientId: null, duration: Duration.hours(4) },
  ],
  spends: [
    spend(SpendTarget.cases.Project.make({ projectId: ratedProject }), "200"),
    spend(
      SpendTarget.cases.WorkspaceMember.make({
        workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
      }),
      "100"
    ),
  ],
});

const { format } = BigDecimal;

const burnFor = (projectId: ProjectId) =>
  burns.find((burn) => burn.projectId === projectId);

describe(makeProjectBurns, () => {
  it("burns a budget with time at the Hourly Rate plus the Project's spend", () => {
    const burn = burnFor(ratedProject);

    expect(
      burn && {
        timeAmount: format(burn.timeAmount),
        spend: format(burn.spend),
        estimatedSpend: format(burn.estimatedSpend),
        spent: format(burn.spent),
        isOverspent: burn.isOverspent,
      }
    ).toStrictEqual({
      timeAmount: "1000",
      spend: "275",
      estimatedSpend: "75",
      spent: "1275",
      isOverspent: true,
    });
  });

  it("leaves time without an Hourly Rate out of what a Project spent", () => {
    const burn = burnFor(unratedProject);

    expect(
      burn && {
        budget: burn.budget,
        unpricedHours: Duration.toHours(burn.unpricedDuration),
        spent: format(burn.spent),
        isOverspent: burn.isOverspent,
      }
    ).toStrictEqual({
      budget: null,
      unpricedHours: 4,
      spent: "25",
      isOverspent: false,
    });
  });
});
