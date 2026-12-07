import { CalendarDate, ProjectId } from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Option, Schema } from "effect";

import { effectiveHourlyRate, splitAmountByWeights } from "#billing";
import { allocateSpends, SpendTarget } from "#spend";

import { ProjectBudgetAmount, ProjectBudgetRenewal } from "./project-budget.ts";
import { burnTime, ProjectBurn } from "./project-burn.ts";
import type { ProjectBurnSources } from "./project-burn.ts";

export const RetainerPeriod = Schema.Struct({
  projectId: ProjectId,
  /** Both days count, in the Workspace Time Zone. */
  firstDay: CalendarDate,
  lastDay: CalendarDate,
  amount: ProjectBudgetAmount,
  /** The Project's time that starts in the period. */
  time: ProjectBurn.fields.time,
  /** The Project's Spend Shares, split over the days of their Spend. */
  spend: ProjectBurn.fields.spend,
}).annotate({ identifier: "RetainerPeriod" });

export type RetainerPeriod = typeof RetainerPeriod.Type;

/** A span of whole days. Both days count. */
type Days = Pick<RetainerPeriod, "firstDay" | "lastDay">;

function midnightUtc(day: CalendarDate): DateTime.Utc {
  return DateTime.makeUnsafe(`${day}T00:00:00Z`);
}

function calendarDate(midnight: DateTime.Utc): CalendarDate {
  return CalendarDate.make(DateTime.formatIsoDateUtc(midnight));
}

/** Every calendar month that has a day from the first day to the last. */
function monthsBetween(
  firstDay: CalendarDate,
  lastDay: CalendarDate
): ReadonlyArray<Days> {
  return Array.unfold(
    DateTime.startOf(midnightUtc(firstDay), "month"),
    (monthStart) => {
      const month = {
        firstDay: calendarDate(monthStart),
        lastDay: calendarDate(DateTime.endOf(monthStart, "month")),
      };

      if (month.firstDay > lastDay) {
        return Option.none();
      }

      return Option.some([
        month,
        DateTime.add(monthStart, { months: 1 }),
      ] as const);
    }
  );
}

/** The days of the month that are also days of the period. */
function daysInMonth({ firstDay, lastDay }: Days, period: Days): number {
  const firstDayInBoth =
    firstDay > period.firstDay ? firstDay : period.firstDay;

  const lastDayInBoth = lastDay < period.lastDay ? lastDay : period.lastDay;

  return (
    Duration.toDays(
      DateTime.distance(midnightUtc(firstDayInBoth), midnightUtc(lastDayInBoth))
    ) + 1
  );
}

function sumAmounts(
  parts: ReadonlyArray<{ readonly amount: BigDecimal.BigDecimal }>
): BigDecimal.BigDecimal {
  return BigDecimal.sumAll(parts.map(({ amount }) => amount));
}

/** The Retainer Period that contains `day`, if the Retainer has started by then. */
export function retainerPeriodOn(
  retainerPeriods: ReadonlyArray<RetainerPeriod>,
  day: CalendarDate
): Option.Option<RetainerPeriod> {
  return Array.findFirst(
    retainerPeriods,
    ({ firstDay, lastDay }) => firstDay <= day && day <= lastDay
  );
}

/** Retainer Periods that ended before `day`, newest first. */
export function finishedRetainerPeriods(
  retainerPeriods: ReadonlyArray<RetainerPeriod>,
  day: CalendarDate
): ReadonlyArray<RetainerPeriod> {
  return retainerPeriods.filter(({ lastDay }) => lastDay < day).toReversed();
}

/**
 * The Retainer Periods of every Retainer, from its first month to the month of `now` in the Workspace
 * Time Zone, oldest first for each Project. A Retainer that starts after that month has none.
 */
export function makeRetainerPeriods({
  currency,
  hourlyRates,
  projects,
  projectBudgets,
  spends,
  timeEntries,
  timeZone,
  now,
}: ProjectBurnSources & {
  readonly now: DateTime.Utc;
}): ReadonlyArray<RetainerPeriod> {
  const hasRetainer = projectBudgets.some(({ renewal }) =>
    ProjectBudgetRenewal.isAnyOf(["Monthly"])(renewal)
  );

  if (!hasRetainer) {
    return [];
  }

  const today = CalendarDate.make(
    DateTime.formatIsoDate(DateTime.setZone(now, timeZone))
  );

  const durationsByProject = Array.groupBy(
    timeEntries.flatMap(({ projectId, interval }) =>
      projectId === null
        ? []
        : [
            {
              projectId,
              month: CalendarDate.make(
                DateTime.formatIsoDate(
                  DateTime.startOf(
                    DateTime.setZone(interval.start, timeZone),
                    "month"
                  )
                )
              ),
              duration: DateTime.distance(interval.start, interval.end),
            },
          ]
    ),
    ({ projectId }) => projectId
  );

  const spendSharePartsByProject = Array.groupBy(
    allocateSpends({ spends, timeEntries, currency, timeZone }).flatMap(
      ({ spend, shares }) => {
        const months = monthsBetween(
          spend.period.firstDay,
          spend.period.lastDay
        );

        const days = months.map((month) => daysInMonth(month, spend.period));

        const isEstimated = SpendTarget.isAnyOf(["WorkspaceMember"])(
          spend.target
        );

        return shares.flatMap((share) =>
          Array.zipWith(
            months,
            splitAmountByWeights(share.amount, days, currency),
            (month, amount) => ({
              projectId: share.projectId,
              month: month.firstDay,
              isEstimated,
              amount,
            })
          )
        );
      }
    ),
    ({ projectId }) => projectId
  );

  const budgetByProject = new Map(
    projectBudgets.map((projectBudget) => [
      projectBudget.projectId,
      projectBudget,
    ])
  );

  return projects.flatMap(({ id: projectId, clientId }) => {
    const projectBudget = budgetByProject.get(projectId);

    if (projectBudget === undefined) {
      return [];
    }

    return ProjectBudgetRenewal.match(projectBudget.renewal, {
      Never: () => [],
      Monthly: (renewal) => {
        const hourlyRate = effectiveHourlyRate(hourlyRates, {
          projectId,
          clientId,
        });

        const durationsByMonth = Array.groupBy(
          durationsByProject[projectId] ?? [],
          ({ month }) => month
        );

        const spendSharePartsByMonth = Array.groupBy(
          spendSharePartsByProject[projectId] ?? [],
          ({ month }) => month
        );

        return monthsBetween(renewal.retainerFirstDay, today).map((month) => {
          const spendShareParts = spendSharePartsByMonth[month.firstDay] ?? [];

          return {
            projectId,
            ...month,
            amount: projectBudget.amount,
            time: burnTime(
              (durationsByMonth[month.firstDay] ?? []).map(
                ({ duration }) => duration
              ),
              hourlyRate,
              currency
            ),
            spend: {
              exact: sumAmounts(
                spendShareParts.filter(({ isEstimated }) => !isEstimated)
              ),
              estimated: sumAmounts(
                spendShareParts.filter(({ isEstimated }) => isEstimated)
              ),
            },
          };
        });
      },
    });
  });
}
