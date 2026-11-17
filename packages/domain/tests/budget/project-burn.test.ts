import { describe, expect, it } from "@effect/vitest";
import { generateUuid, ProjectId } from "@recount/kernel";
import { BigDecimal, Duration, Schema } from "effect";

import {
  CurrencyCode,
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "#billing";
import {
  makeProjectBurns,
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "#budget";

const ratedProject = ProjectId.make(generateUuid());
const unratedProject = ProjectId.make(generateUuid());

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
      amount: Schema.decodeSync(ProjectBudgetAmountFromString)("900"),
    }),
  ],
  projectTime: [
    {
      projectId: ratedProject,
      clientId: null,
      entryDuration: Duration.hours(5),
      entryCount: 2,
    },
    {
      projectId: unratedProject,
      clientId: null,
      entryDuration: Duration.hours(4),
      entryCount: 1,
    },
  ],
});

const { format } = BigDecimal;

const burnFor = (projectId: ProjectId) =>
  burns.find((burn) => burn.projectId === projectId);

describe(makeProjectBurns, () => {
  it("burns a budget with time at the Hourly Rate", () => {
    const burn = burnFor(ratedProject);

    expect(
      burn && {
        spent: format(burn.spent),
        isOverspent: burn.isOverspent,
      }
    ).toStrictEqual({
      spent: "1000",
      isOverspent: true,
    });
  });

  it("rounds each Time Entry alone, so what it spent equals a report's amount", () => {
    const [burn] = makeProjectBurns({
      currency: CurrencyCode.make("EUR"),
      hourlyRates: [
        HourlyRate.make({
          target: HourlyRateTarget.cases.Workspace.make({}),
          amount: Schema.decodeSync(HourlyRateAmountFromString)("100"),
        }),
      ],
      projectBudgets: [],
      projectTime: [
        {
          projectId: ratedProject,
          clientId: null,
          entryDuration: Duration.minutes(7),
          entryCount: 3,
        },
      ],
    });

    // 7 minutes at 100 per hour is 11.666…, which rounds to 11.67 per entry.
    expect(burn && format(burn.spent)).toBe("35.01");
  });

  it("leaves time without an Hourly Rate out of what a Project spent", () => {
    const burn = burnFor(unratedProject);

    expect(
      burn && {
        budget: burn.budget,
        trackedHours: Duration.toHours(burn.trackedDuration),
        unpricedHours: Duration.toHours(burn.unpricedDuration),
        spent: format(burn.spent),
        isOverspent: burn.isOverspent,
      }
    ).toStrictEqual({
      budget: null,
      trackedHours: 4,
      unpricedHours: 4,
      spent: "0",
      isOverspent: false,
    });
  });
});
