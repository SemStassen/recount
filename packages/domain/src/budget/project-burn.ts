import { ProjectId } from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Schema } from "effect";

import { amountAtHourlyRate, effectiveHourlyRate } from "#billing";
import type { CurrencyCode, HourlyRate } from "#billing";
import type { Project } from "#project";
import type { SpendShare } from "#spend";
import type { TimeEntry } from "#time-entry";

import { ProjectBudgetAmount } from "./project-budget.ts";
import type { ProjectBudget } from "./project-budget.ts";

export const ProjectBurn = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(ProjectBudgetAmount),
  trackedDuration: Schema.Duration,
  /** Tracked time at the Project's effective Hourly Rate, billable or not. Zero without a rate. */
  timeAtHourlyRate: Schema.BigDecimal,
  /** The Project's Spend, with its shares of Workspace Members' Spend. */
  spend: Schema.BigDecimal,
  /** The part of `spend` split from Workspace Members' Spend by their time. */
  estimatedSpend: Schema.BigDecimal,
});

export type ProjectBurn = typeof ProjectBurn.Type;

/** What a Project has spent so far: its time and its Spend. */
export function projectBurnSpent({
  timeAtHourlyRate,
  spend,
}: ProjectBurn): BigDecimal.BigDecimal {
  return BigDecimal.sum(timeAtHourlyRate, spend);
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

/** What a Project spent as a ratio of its Project Budget: 1 is the whole budget. */
export function projectBudgetSpentRatio({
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
  spendShares,
  timeEntries,
}: {
  readonly currency: CurrencyCode;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projects: ReadonlyArray<Pick<Project, "id" | "clientId">>;
  readonly projectBudgets: ReadonlyArray<ProjectBudget>;
  readonly spendShares: ReadonlyArray<SpendShare>;
  readonly timeEntries: ReadonlyArray<
    Pick<TimeEntry, "startedAt" | "stoppedAt"> & {
      readonly projectId: ProjectId;
    }
  >;
}): ReadonlyArray<ProjectBurn> {
  const spendSharesByProject = Array.groupBy(
    spendShares,
    ({ projectId }) => projectId
  );

  const budgetByProject = new Map(
    projectBudgets.map(({ projectId, amount }) => [projectId, amount])
  );

  const timeEntriesByProject = Array.groupBy(
    timeEntries,
    ({ projectId }) => projectId
  );

  return projects.map(({ id: projectId, clientId }) => {
    const entryDurations = (timeEntriesByProject[projectId] ?? []).map(
      ({ startedAt, stoppedAt }) => DateTime.distance(startedAt, stoppedAt)
    );

    const budget = budgetByProject.get(projectId) ?? null;
    const projectSpendShares = spendSharesByProject[projectId] ?? [];

    const spend = BigDecimal.sumAll(
      projectSpendShares.map(({ amount }) => amount)
    );

    const estimatedSpend = BigDecimal.sumAll(
      projectSpendShares
        .filter(({ isEstimate }) => isEstimate)
        .map(({ amount }) => amount)
    );

    const trackedDuration = Array.reduce(
      entryDurations,
      Duration.zero,
      (total, entryDuration) => Duration.sum(total, entryDuration)
    );

    const hourlyRate = effectiveHourlyRate(hourlyRates, {
      projectId,
      clientId,
    });

    return {
      projectId,
      budget,
      trackedDuration,
      // Each Time Entry rounds alone, as in a report, so both show the same amount.
      timeAtHourlyRate: BigDecimal.sumAll(
        hourlyRate === null
          ? []
          : entryDurations.map((entryDuration) =>
              amountAtHourlyRate(entryDuration, hourlyRate, currency)
            )
      ),
      spend,
      estimatedSpend,
    };
  });
}
