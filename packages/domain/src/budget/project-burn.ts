import { ProjectId } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import * as CalendarDateRange from "@recount/kernel/calendar-date-range";
import * as CalendarMonth from "@recount/kernel/calendar-month";
import { Array, BigDecimal, DateTime, Duration, Schema } from "effect";

import {
  amountAtHourlyRate,
  makeHourlyRateResolver,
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
}).annotate({ identifier: "BurnTotals" });

export type BurnTotals = typeof BurnTotals.Type;

export const RetainerPeriod = Schema.Struct({
  month: CalendarMonth.Schema,
  total: BurnTotals,
}).annotate({ identifier: "RetainerPeriod" });

export type RetainerPeriod = typeof RetainerPeriod.Type;

export const ProjectBudgetBurn = Schema.TaggedUnion({
  Fixed: {
    amount: ProjectBudgetAmount,
  },
  UpcomingRetainer: {
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth.Schema,
  },
  ActiveRetainer: {
    amount: ProjectBudgetAmount,
    startMonth: CalendarMonth.Schema,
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

export function burnTotalsSpent({
  time,
  spend,
}: BurnTotals): BigDecimal.BigDecimal {
  return BigDecimal.sumAll([time.atHourlyRate, spend.exact, spend.estimated]);
}

export function isProjectBudgetOverspent({
  budget,
  spent,
}: {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
}): boolean {
  return BigDecimal.isGreaterThan(spent, budget);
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

interface ProjectTimeEntry {
  readonly month: CalendarMonth.CalendarMonth;
  readonly day: CalendarDate.CalendarDate;
  readonly duration: Duration.Duration;
}

interface ProjectSpendShare {
  readonly period: CalendarDateRange.CalendarDateRange;
  readonly isEstimated: boolean;
  readonly amount: BigDecimal.BigDecimal;
}

/** Each Time Entry rounds alone, as in a report, so both show the same amount. Each is priced at the Hourly Rate of its day. */
function burnTotals(
  timeEntries: ReadonlyArray<ProjectTimeEntry>,
  spendShares: ReadonlyArray<Pick<ProjectSpendShare, "isEstimated" | "amount">>,
  hourlyRateOn: (day: CalendarDate.CalendarDate) => HourlyRateAmount | null,
  currency: CurrencyCode
): BurnTotals {
  let duration = Duration.zero;
  let atHourlyRate = BigDecimal.fromBigInt(0n);

  for (const timeEntry of timeEntries) {
    duration = Duration.sum(duration, timeEntry.duration);

    const hourlyRate = hourlyRateOn(timeEntry.day);

    if (hourlyRate !== null) {
      atHourlyRate = BigDecimal.sum(
        atHourlyRate,
        amountAtHourlyRate(timeEntry.duration, hourlyRate, currency)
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
  hourlyRateOn,
  currency,
  currentMonth,
  timeEntries,
  spendShares,
}: {
  readonly projectId: ProjectId;
  readonly projectBudget: ProjectBudget | undefined;
  readonly hourlyRateOn: (
    day: CalendarDate.CalendarDate
  ) => HourlyRateAmount | null;
  readonly currency: CurrencyCode;
  readonly currentMonth: CalendarMonth.CalendarMonth;
  readonly timeEntries: ReadonlyArray<ProjectTimeEntry>;
  readonly spendShares: ReadonlyArray<ProjectSpendShare>;
}): ProjectBurn {
  const total = burnTotals(timeEntries, spendShares, hourlyRateOn, currency);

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

      const timeEntriesByMonth = Array.groupBy(
        timeEntries,
        ({ month }) => month
      );

      const spendSharePartsByMonth = Array.groupBy(
        spendShares.flatMap(({ period, isEstimated, amount: shareAmount }) => {
          const months = CalendarMonth.inclusive(
            CalendarMonth.fromDate(period.firstDay),
            CalendarMonth.fromDate(period.lastDay)
          );

          const days = months.map((month) =>
            CalendarDateRange.overlapDays(
              CalendarMonth.toDateRange(month),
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

      const makePeriod = (
        month: CalendarMonth.CalendarMonth
      ): RetainerPeriod => ({
        month,
        total: burnTotals(
          timeEntriesByMonth[month] ?? [],
          spendSharePartsByMonth[month] ?? [],
          hourlyRateOn,
          currency
        ),
      });

      const months = CalendarMonth.inclusive(startMonth, currentMonth);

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
  const currentMonth = CalendarMonth.inZone(now, timeZone);

  const timeEntriesByProject = Array.groupBy(
    timeEntries.flatMap(({ projectId, interval }) => {
      if (projectId === null) {
        return [];
      }

      const day = CalendarDate.inZone(interval.start, timeZone);

      return [
        {
          projectId,
          month: CalendarMonth.fromDate(day),
          day,
          duration: DateTime.distance(interval.start, interval.end),
        },
      ];
    }),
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
      hourlyRateOn: makeHourlyRateResolver(hourlyRates, {
        projectId,
        clientId,
      }),
      currency,
      currentMonth,
      timeEntries: timeEntriesByProject[projectId] ?? [],
      spendShares: spendSharesByProject[projectId] ?? [],
    })
  );
}
