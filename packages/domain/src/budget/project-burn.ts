import { ProjectId } from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Schema } from "effect";

import { amountAtHourlyRate, effectiveHourlyRate } from "#billing";
import type { CurrencyCode, HourlyRate } from "#billing";
import type { Project } from "#project";
import type { TimeEntry } from "#time-entry";

import { ProjectBudgetAmount } from "./project-budget.ts";
import type { ProjectBudget } from "./project-budget.ts";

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
  timeEntries,
}: {
  readonly currency: CurrencyCode;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projects: ReadonlyArray<Pick<Project, "id" | "clientId">>;
  readonly projectBudgets: ReadonlyArray<ProjectBudget>;
  readonly timeEntries: ReadonlyArray<
    Pick<TimeEntry, "startedAt" | "stoppedAt"> & {
      readonly projectId: ProjectId;
    }
  >;
}): ReadonlyArray<ProjectBurn> {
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

    const trackedDuration = Array.reduce(
      entryDurations,
      Duration.zero,
      (total, entryDuration) => Duration.sum(total, entryDuration)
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
        entryDurations.map((entryDuration) =>
          amountAtHourlyRate(entryDuration, hourlyRate, currency)
        )
      ),
    };
  });
}
