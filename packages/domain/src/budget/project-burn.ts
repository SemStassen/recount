import type { ClientId, ProjectId } from "@recount/kernel";
import { Array, BigDecimal, Duration } from "effect";

import { amountForTime, effectiveHourlyRate } from "#billing";
import type { CurrencyCode, HourlyRate } from "#billing";

import type { ProjectBudget, ProjectBudgetAmount } from "./project-budget.ts";

/** The Time Entries of one Project that have the same duration. */
interface ProjectEntryTime {
  readonly projectId: ProjectId;
  readonly clientId: ClientId | null;
  readonly entryDuration: Duration.Duration;
  readonly entryCount: number;
}

export interface ProjectBurn {
  readonly projectId: ProjectId;
  readonly budget: ProjectBudgetAmount | null;
  /** Tracked time at the Project's effective Hourly Rate, billable or not. */
  readonly timeAmount: BigDecimal.BigDecimal;
  /** Tracked time that no Hourly Rate prices, which `timeAmount` leaves out. */
  readonly unpricedDuration: Duration.Duration;
  readonly spent: BigDecimal.BigDecimal;
  /** False without a budget. */
  readonly isOverspent: boolean;
}

const zero = BigDecimal.fromBigInt(0n);

/**
 * What each Project with time or a Project Budget has burned:
 * its time at its effective Hourly Rate.
 */
export function makeProjectBurns({
  currency,
  hourlyRates,
  projectBudgets,
  projectTime,
}: {
  readonly currency: CurrencyCode;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projectBudgets: ReadonlyArray<ProjectBudget>;
  readonly projectTime: ReadonlyArray<ProjectEntryTime>;
}): ReadonlyArray<ProjectBurn> {
  const budgets = new Map(
    projectBudgets.map(({ projectId, amount }) => [projectId, amount])
  );

  const times = Array.groupBy(projectTime, ({ projectId }) => projectId);

  const projectIds = new Set([
    ...projectTime.map(({ projectId }) => projectId),
    ...budgets.keys(),
  ]);

  return [...projectIds].map((projectId) => {
    let timeAmount = zero;
    let unpricedDuration = Duration.zero;

    for (const time of times[projectId] ?? []) {
      const hourlyRate = effectiveHourlyRate(hourlyRates, {
        projectId,
        clientId: time.clientId,
      });

      if (hourlyRate === null) {
        unpricedDuration = Duration.sum(
          unpricedDuration,
          Duration.times(time.entryDuration, time.entryCount)
        );
      } else {
        // Each Time Entry rounds alone, as in a report, so both show the same amount.
        timeAmount = BigDecimal.sum(
          timeAmount,
          BigDecimal.multiply(
            amountForTime(time.entryDuration, hourlyRate, currency),
            BigDecimal.fromBigInt(BigInt(time.entryCount))
          )
        );
      }
    }

    const spent = timeAmount;
    const budget = budgets.get(projectId) ?? null;

    return {
      projectId,
      budget,
      timeAmount,
      unpricedDuration,
      spent,
      isOverspent: budget !== null && BigDecimal.isGreaterThan(spent, budget),
    };
  });
}
