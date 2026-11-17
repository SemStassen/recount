import { ProjectId } from "@recount/kernel";
import { Array, BigDecimal, Duration, Schema } from "effect";

import { amountAtHourlyRate, effectiveHourlyRate } from "#billing";
import type { CurrencyCode, HourlyRate } from "#billing";
import type { Project } from "#project";

import { ProjectBudgetAmount } from "./project-budget.ts";
import type { ProjectBudget } from "./project-budget.ts";

/** The Time Entries of one Project that have the same duration. */
interface ProjectEntryTime {
  readonly projectId: ProjectId;
  readonly entryDuration: Duration.Duration;
  readonly entryCount: number;
}

export const ProjectBurn = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(ProjectBudgetAmount),
  trackedDuration: Schema.Duration,
  /** Tracked time at the Project's effective Hourly Rate, billable or not. Zero without a rate. */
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

/** One Project Burn for each Project. */
export function makeProjectBurns({
  currency,
  hourlyRates,
  projects,
  projectBudgets,
  projectTime,
}: {
  readonly currency: CurrencyCode;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projects: ReadonlyArray<Pick<Project, "id" | "clientId">>;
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

  return projects.map(({ id: projectId, clientId }) => {
    const entryTimes = timeByProject[projectId] ?? [];
    const budget = budgetByProject.get(projectId) ?? null;

    const trackedDuration = Array.reduce(
      entryTimes,
      Duration.zero,
      (total, { entryDuration, entryCount }) =>
        Duration.sum(total, Duration.times(entryDuration, entryCount))
    );

    const hourlyRate = effectiveHourlyRate(hourlyRates, {
      projectId,
      clientId,
    });

    if (hourlyRate === null) {
      return {
        projectId,
        budget,
        trackedDuration,
        spent: BigDecimal.fromBigInt(0n),
      };
    }

    return {
      projectId,
      budget,
      trackedDuration,
      // Each Time Entry rounds alone, as in a report, so both show the same amount.
      spent: BigDecimal.sumAll(
        entryTimes.map(({ entryDuration, entryCount }) =>
          BigDecimal.multiply(
            amountAtHourlyRate(entryDuration, hourlyRate, currency),
            BigDecimal.fromBigInt(BigInt(entryCount))
          )
        )
      ),
    };
  });
}
