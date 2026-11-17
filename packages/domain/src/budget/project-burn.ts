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
  readonly trackedDuration: Duration.Duration;
  /** Tracked time that no Hourly Rate prices, which `spent` leaves out. */
  readonly unpricedDuration: Duration.Duration;
  /** Tracked time at the Project's effective Hourly Rate, billable or not. */
  readonly spent: BigDecimal.BigDecimal;
  readonly isOverspent: boolean;
}

const zero = BigDecimal.fromBigInt(0n);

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
  const budgetByProject = new Map(
    projectBudgets.map(({ projectId, amount }) => [projectId, amount])
  );

  const timeByProject = Array.groupBy(
    projectTime,
    ({ projectId }) => projectId
  );

  const projectIds = new Set([
    ...projectTime.map(({ projectId }) => projectId),
    ...budgetByProject.keys(),
  ]);

  return [...projectIds].map((projectId) => {
    let spent = zero;
    let trackedDuration = Duration.zero;
    let unpricedDuration = Duration.zero;

    for (const entryTime of timeByProject[projectId] ?? []) {
      const duration = Duration.times(
        entryTime.entryDuration,
        entryTime.entryCount
      );

      trackedDuration = Duration.sum(trackedDuration, duration);

      const hourlyRate = effectiveHourlyRate(hourlyRates, {
        projectId,
        clientId: entryTime.clientId,
      });

      if (hourlyRate === null) {
        unpricedDuration = Duration.sum(unpricedDuration, duration);
      } else {
        // Each Time Entry rounds alone, as in a report, so both show the same amount.
        spent = BigDecimal.sum(
          spent,
          BigDecimal.multiply(
            amountForTime(entryTime.entryDuration, hourlyRate, currency),
            BigDecimal.fromBigInt(BigInt(entryTime.entryCount))
          )
        );
      }
    }

    const budget = budgetByProject.get(projectId) ?? null;

    return {
      projectId,
      budget,
      trackedDuration,
      unpricedDuration,
      spent,
      isOverspent: budget !== null && BigDecimal.isGreaterThan(spent, budget),
    };
  });
}
