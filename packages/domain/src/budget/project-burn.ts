import {
  CalendarDate,
  CalendarDateRange,
  calendarDateRangeOverlapDays,
  CalendarMonth,
  calendarMonthFromDate,
  calendarMonthsBetween,
  calendarMonthToDateRange,
  ProjectId,
} from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Schema } from "effect";

import {
  amountAtHourlyRate,
  effectiveHourlyRate,
  splitAmountByWeights,
} from "#billing";
import type { CurrencyCode, HourlyRate, HourlyRateAmount } from "#billing";
import type { Project } from "#project";
import { allocateSpends, SpendTarget } from "#spend";
import type { Spend, SpendAllocation, SpendShare } from "#spend";
import type { TimeEntry } from "#time-entry";

import { Budget, ProjectBudgetAmount } from "./project-budget.ts";
import type { ProjectBudget } from "./project-budget.ts";

export const BurnTotals = Schema.Struct({
  time: Schema.Struct({
    duration: Schema.Duration,
    /** Billable or not, at the Project's effective Hourly Rate. Zero without a rate. */
    atHourlyRate: Schema.BigDecimal,
  }),
  /** The Project's Spend Shares: exact for Spend paid for the Project, estimated when split by time. */
  spend: Schema.Struct({
    exact: Schema.BigDecimal,
    estimated: Schema.BigDecimal,
  }),
});

export type BurnTotals = typeof BurnTotals.Type;

export const RetainerPeriod = Schema.Struct({
  month: CalendarMonth,
  period: CalendarDateRange,
  amount: ProjectBudgetAmount,
  total: BurnTotals,
}).annotate({ identifier: "RetainerPeriod" });

export type RetainerPeriod = typeof RetainerPeriod.Type;

export const ProjectBurn = Schema.TaggedUnion({
  Unbudgeted: {
    projectId: ProjectId,
    total: BurnTotals,
  },
  FixedBudget: {
    projectId: ProjectId,
    amount: ProjectBudgetAmount,
    total: BurnTotals,
  },
  UpcomingRetainer: {
    projectId: ProjectId,
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth,
    total: BurnTotals,
  },
  ActiveRetainer: {
    projectId: ProjectId,
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth,
    total: BurnTotals,
    currentPeriod: RetainerPeriod,
    finishedPeriods: Schema.Array(RetainerPeriod),
  },
}).annotate({ identifier: "ProjectBurn" });

export type ProjectBurn = typeof ProjectBurn.Type;

export function projectBurnSpent({
  time,
  spend,
}: BurnTotals): BigDecimal.BigDecimal {
  return BigDecimal.sumAll([time.atHourlyRate, spend.exact, spend.estimated]);
}

export function isProjectBudgetOverspent({
  budget,
  spent,
}: {
  readonly budget: ProjectBudgetAmount | null;
  readonly spent: BigDecimal.BigDecimal;
}): boolean {
  return budget !== null && BigDecimal.isGreaterThan(spent, budget);
}

export function projectBudgetSpentRatio({
  budget,
  spent,
}: {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
}): number {
  return BigDecimal.toNumberUnsafe(spent) / BigDecimal.toNumberUnsafe(budget);
}

function spendSharesByProject(
  spendAllocations: ReadonlyArray<SpendAllocation>
) {
  return Array.groupBy(
    spendAllocations.flatMap(({ shares }) => shares),
    ({ projectId }) => projectId
  );
}

function sumSpendShares(
  spendShares: ReadonlyArray<SpendShare> = []
): BigDecimal.BigDecimal {
  return BigDecimal.sumAll(spendShares.map(({ amount }) => amount));
}

/** Each Time Entry rounds alone, as in a report, so both show the same amount. */
function burnTime(
  durations: ReadonlyArray<Duration.Duration>,
  hourlyRate: HourlyRateAmount | null,
  currency: CurrencyCode
): BurnTotals["time"] {
  return {
    duration: Array.reduce(durations, Duration.zero, (total, duration) =>
      Duration.sum(total, duration)
    ),
    atHourlyRate:
      hourlyRate === null
        ? BigDecimal.fromBigInt(0n)
        : BigDecimal.sumAll(
            durations.map((duration) =>
              amountAtHourlyRate(duration, hourlyRate, currency)
            )
          ),
  };
}

export function makeProjectBurns({
  currency,
  hourlyRates,
  projects,
  projectBudgets,
  spends,
  timeEntries,
  timeZone,
  now,
}: {
  readonly currency: CurrencyCode;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projects: ReadonlyArray<Pick<Project, "id" | "clientId">>;
  readonly projectBudgets: ReadonlyArray<ProjectBudget>;
  readonly spends: ReadonlyArray<Spend>;
  readonly timeEntries: ReadonlyArray<
    Pick<TimeEntry, "workspaceMemberId" | "projectId" | "interval">
  >;
  readonly timeZone: DateTime.TimeZone;
  readonly now: DateTime.Utc;
}): ReadonlyArray<ProjectBurn> {
  const currentMonth = calendarMonthFromDate(
    CalendarDate.make(DateTime.formatIsoDate(DateTime.setZone(now, timeZone)))
  );

  const budgetByProject = new Map(
    projectBudgets.map((projectBudget) => [
      projectBudget.projectId,
      projectBudget,
    ])
  );

  const entriesByProject = Array.groupBy(
    timeEntries.flatMap(({ projectId, interval }) =>
      projectId === null
        ? []
        : [
            {
              projectId,
              month: calendarMonthFromDate(
                CalendarDate.make(
                  DateTime.formatIsoDate(
                    DateTime.setZone(interval.start, timeZone)
                  )
                )
              ),
              duration: DateTime.distance(interval.start, interval.end),
            },
          ]
    ),
    ({ projectId }) => projectId
  );

  const spendAllocations = allocateSpends({
    spends,
    timeEntries,
    currency,
    timeZone,
  });

  const exactSpendSharesByProject = spendSharesByProject(
    spendAllocations.filter(({ spend }) =>
      SpendTarget.isAnyOf(["Project"])(spend.target)
    )
  );

  const estimatedSpendSharesByProject = spendSharesByProject(
    spendAllocations.filter(({ spend }) =>
      SpendTarget.isAnyOf(["WorkspaceMember"])(spend.target)
    )
  );

  const hasRetainer = projectBudgets.some(({ budget }) =>
    Budget.isAnyOf(["MonthlyRetainer"])(budget)
  );

  const spendSharePartsByProject = hasRetainer
    ? Array.groupBy(
        spendAllocations.flatMap(({ spend, shares }) => {
          const months = calendarMonthsBetween(
            calendarMonthFromDate(spend.period.firstDay),
            calendarMonthFromDate(spend.period.lastDay)
          );

          const days = months.map((month) =>
            calendarDateRangeOverlapDays(
              calendarMonthToDateRange(month),
              spend.period
            )
          );

          const isEstimated = SpendTarget.isAnyOf(["WorkspaceMember"])(
            spend.target
          );

          return shares.flatMap((share) =>
            Array.zipWith(
              months,
              splitAmountByWeights(share.amount, days, currency),
              (month, amount) => ({
                projectId: share.projectId,
                month,
                isEstimated,
                amount,
              })
            )
          );
        }),
        ({ projectId }) => projectId
      )
    : {};

  return projects.map(({ id: projectId, clientId }) => {
    const projectEntries = entriesByProject[projectId] ?? [];

    const hourlyRate = effectiveHourlyRate(hourlyRates, {
      projectId,
      clientId,
    });

    const total: BurnTotals = {
      time: burnTime(
        projectEntries.map(({ duration }) => duration),
        hourlyRate,
        currency
      ),
      spend: {
        exact: sumSpendShares(exactSpendSharesByProject[projectId]),
        estimated: sumSpendShares(estimatedSpendSharesByProject[projectId]),
      },
    };

    const projectBudget = budgetByProject.get(projectId);

    if (projectBudget === undefined) {
      return ProjectBurn.cases.Unbudgeted.make({ projectId, total });
    }

    return Budget.match(projectBudget.budget, {
      Fixed: ({ amount }) =>
        ProjectBurn.cases.FixedBudget.make({ projectId, amount, total }),
      MonthlyRetainer: ({ amount, startMonth }) => {
        if (startMonth > currentMonth) {
          return ProjectBurn.cases.UpcomingRetainer.make({
            projectId,
            amount,
            startMonth,
            total,
          });
        }

        const durationsByMonth = Array.groupBy(
          projectEntries,
          ({ month }) => month
        );

        const spendSharePartsByMonth = Array.groupBy(
          spendSharePartsByProject[projectId] ?? [],
          ({ month }) => month
        );

        const makePeriod = (month: CalendarMonth): RetainerPeriod => {
          const spendShareParts = spendSharePartsByMonth[month] ?? [];

          return {
            month,
            period: calendarMonthToDateRange(month),
            amount,
            total: {
              time: burnTime(
                (durationsByMonth[month] ?? []).map(({ duration }) => duration),
                hourlyRate,
                currency
              ),
              spend: {
                exact: BigDecimal.sumAll(
                  spendShareParts
                    .filter(({ isEstimated }) => !isEstimated)
                    .map(({ amount: partAmount }) => partAmount)
                ),
                estimated: BigDecimal.sumAll(
                  spendShareParts
                    .filter(({ isEstimated }) => isEstimated)
                    .map(({ amount: partAmount }) => partAmount)
                ),
              },
            },
          };
        };

        const months = calendarMonthsBetween(startMonth, currentMonth);
        const currentPeriod = makePeriod(currentMonth);

        const finishedPeriods = Array.dropRight(months, 1)
          .toReversed()
          .map(makePeriod);

        return ProjectBurn.cases.ActiveRetainer.make({
          projectId,
          amount,
          startMonth,
          total,
          currentPeriod,
          finishedPeriods,
        });
      },
    });
  });
}
