import { ProjectId } from "@recount/kernel";
import type { ClientId } from "@recount/kernel";
import { Array, BigDecimal, Duration, Schema } from "effect";

import { amountAtHourlyRate, effectiveHourlyRate } from "#billing";
import type { CurrencyCode, HourlyRate } from "#billing";

import { ProjectBudgetAmount } from "./project-budget.ts";
import type { ProjectBudget } from "./project-budget.ts";

/** The Time Entries of one Project that have the same duration. */
interface ProjectEntryTime {
  readonly projectId: ProjectId;
  readonly clientId: ClientId | null;
  readonly entryDuration: Duration.Duration;
  readonly entryCount: number;
}

export const ProjectBurn = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(ProjectBudgetAmount),
  trackedDuration: Schema.Duration,
  /** Tracked time that no Hourly Rate prices, which `spent` leaves out. */
  unpricedDuration: Schema.Duration,
  /** Tracked time at the Project's effective Hourly Rate, billable or not. */
  spent: Schema.BigDecimal,
});

export type ProjectBurn = typeof ProjectBurn.Type;

export function isProjectBudgetOverspent({
  budget,
  spent,
}: Pick<ProjectBurn, "budget" | "spent">): boolean {
  return budget !== null && BigDecimal.isGreaterThan(spent, budget);
}

/** What a Project spent as a share of its Project Budget: 1 is the whole budget. */
export function projectBudgetSpentShare({
  budget,
  spent,
}: {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
}): number {
  return BigDecimal.toNumberUnsafe(spent) / BigDecimal.toNumberUnsafe(budget);
}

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
    let spent = BigDecimal.fromBigInt(0n);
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
            amountAtHourlyRate(entryTime.entryDuration, hourlyRate, currency),
            BigDecimal.fromBigInt(BigInt(entryTime.entryCount))
          )
        );
      }
    }

    return {
      projectId,
      budget: budgetByProject.get(projectId) ?? null,
      trackedDuration,
      unpricedDuration,
      spent,
    };
  });
}
