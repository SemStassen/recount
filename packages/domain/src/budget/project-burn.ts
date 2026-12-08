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
import type { Spend } from "#spend";
import type { TimeEntry } from "#time-entry";

import { ProjectBudget, ProjectBudgetAmount } from "./project-budget.ts";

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

export const ProjectBudgetBurn = Schema.TaggedUnion({
  Fixed: {
    amount: ProjectBudgetAmount,
  },
  UpcomingRetainer: {
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth,
  },
  ActiveRetainer: {
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth,
    currentPeriod: RetainerPeriod,
    finishedPeriods: Schema.Array(RetainerPeriod),
  },
}).annotate({ identifier: "ProjectBudgetBurn" });

export type ProjectBudgetBurn = typeof ProjectBudgetBurn.Type;

export const ProjectBurn = Schema.Struct({
  projectId: ProjectId,
  total: BurnTotals,
  budget: Schema.NullOr(ProjectBudgetBurn),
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

interface ProjectEntry {
  readonly month: CalendarMonth;
  readonly duration: Duration.Duration;
}

interface ProjectSpendShare {
  readonly period: CalendarDateRange;
  readonly isEstimated: boolean;
  readonly amount: BigDecimal.BigDecimal;
}

function monthInZone(
  instant: DateTime.Utc,
  timeZone: DateTime.TimeZone
): CalendarMonth {
  return calendarMonthFromDate(
    CalendarDate.make(
      DateTime.formatIsoDate(DateTime.setZone(instant, timeZone))
    )
  );
}

/** Each Time Entry rounds alone, as in a report, so both show the same amount. */
function burnTotals(
  entries: ReadonlyArray<Pick<ProjectEntry, "duration">>,
  spendShares: ReadonlyArray<Pick<ProjectSpendShare, "isEstimated" | "amount">>,
  hourlyRate: HourlyRateAmount | null,
  currency: CurrencyCode
): BurnTotals {
  let duration = Duration.zero;
  let atHourlyRate = BigDecimal.fromBigInt(0n);

  for (const entry of entries) {
    duration = Duration.sum(duration, entry.duration);

    if (hourlyRate !== null) {
      atHourlyRate = BigDecimal.sum(
        atHourlyRate,
        amountAtHourlyRate(entry.duration, hourlyRate, currency)
      );
    }
  }

  let exact = BigDecimal.fromBigInt(0n);
  let estimated = BigDecimal.fromBigInt(0n);

  for (const share of spendShares) {
    if (share.isEstimated) {
      estimated = BigDecimal.sum(estimated, share.amount);
    } else {
      exact = BigDecimal.sum(exact, share.amount);
    }
  }

  return {
    time: { duration, atHourlyRate },
    spend: { exact, estimated },
  };
}

function makeProjectBurn({
  projectId,
  projectBudget,
  hourlyRate,
  currency,
  currentMonth,
  entries,
  spendShares,
}: {
  readonly projectId: ProjectId;
  readonly projectBudget: ProjectBudget | undefined;
  readonly hourlyRate: HourlyRateAmount | null;
  readonly currency: CurrencyCode;
  readonly currentMonth: CalendarMonth;
  readonly entries: ReadonlyArray<ProjectEntry>;
  readonly spendShares: ReadonlyArray<ProjectSpendShare>;
}): ProjectBurn {
  const total = burnTotals(entries, spendShares, hourlyRate, currency);

  if (projectBudget === undefined) {
    return { projectId, total, budget: null };
  }

  const budget = ProjectBudget.match(projectBudget, {
    Fixed: ({ amount }) => ProjectBudgetBurn.cases.Fixed.make({ amount }),
    MonthlyRetainer: ({ amount, startMonth }) => {
      if (startMonth > currentMonth) {
        return ProjectBudgetBurn.cases.UpcomingRetainer.make({
          amount,
          startMonth,
        });
      }

      const entriesByMonth = Array.groupBy(entries, ({ month }) => month);

      const spendSharePartsByMonth = Array.groupBy(
        spendShares.flatMap(({ period, isEstimated, amount: shareAmount }) => {
          const months = calendarMonthsBetween(
            calendarMonthFromDate(period.firstDay),
            calendarMonthFromDate(period.lastDay)
          );

          const days = months.map((month) =>
            calendarDateRangeOverlapDays(
              calendarMonthToDateRange(month),
              period
            )
          );

          return Array.zipWith(
            months,
            splitAmountByWeights(shareAmount, days, currency),
            (month, partAmount) => ({
              month,
              isEstimated,
              amount: partAmount,
            })
          );
        }),
        ({ month }) => month
      );

      const makePeriod = (month: CalendarMonth): RetainerPeriod => ({
        month,
        period: calendarMonthToDateRange(month),
        amount,
        total: burnTotals(
          entriesByMonth[month] ?? [],
          spendSharePartsByMonth[month] ?? [],
          hourlyRate,
          currency
        ),
      });

      const months = calendarMonthsBetween(startMonth, currentMonth);

      return ProjectBudgetBurn.cases.ActiveRetainer.make({
        amount,
        startMonth,
        currentPeriod: makePeriod(currentMonth),
        finishedPeriods: Array.dropRight(months, 1)
          .toReversed()
          .map(makePeriod),
      });
    },
  });

  return { projectId, total, budget };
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
  readonly projectBudgets: ReadonlyMap<ProjectId, ProjectBudget>;
  readonly spends: ReadonlyArray<Spend>;
  readonly timeEntries: ReadonlyArray<
    Pick<TimeEntry, "workspaceMemberId" | "projectId" | "interval">
  >;
  readonly timeZone: DateTime.TimeZone;
  readonly now: DateTime.Utc;
}): ReadonlyArray<ProjectBurn> {
  const currentMonth = monthInZone(now, timeZone);

  const entriesByProject = Array.groupBy(
    timeEntries.flatMap(({ projectId, interval }) =>
      projectId === null
        ? []
        : [
            {
              projectId,
              month: monthInZone(interval.start, timeZone),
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

  const spendSharesByProject = Array.groupBy(
    spendAllocations.flatMap(({ spend, shares }) => {
      const isEstimated = SpendTarget.isAnyOf(["WorkspaceMember"])(
        spend.target
      );

      return shares.map(({ projectId, amount }) => ({
        projectId,
        period: spend.period,
        isEstimated,
        amount,
      }));
    }),
    ({ projectId }) => projectId
  );

  return projects.map(({ id: projectId, clientId }) =>
    makeProjectBurn({
      projectId,
      projectBudget: projectBudgets.get(projectId),
      hourlyRate: effectiveHourlyRate(hourlyRates, { projectId, clientId }),
      currency,
      currentMonth,
      entries: entriesByProject[projectId] ?? [],
      spendShares: spendSharesByProject[projectId] ?? [],
    })
  );
}
