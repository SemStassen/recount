import { ProjectId } from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Schema } from "effect";

import { amountAtHourlyRate, effectiveHourlyRate } from "#billing";
import type { CurrencyCode, HourlyRate } from "#billing";
import type { Project } from "#project";
import { allocateSpend } from "#spend";
import type { Spend } from "#spend";
import type { TimeEntry } from "#time-entry";

import { ProjectBudgetAmount } from "./project-budget.ts";
import type { ProjectBudget } from "./project-budget.ts";

export const ProjectBurn = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(ProjectBudgetAmount),
  /** Tracked time, billable or not, and what it is worth at the Project's effective Hourly Rate. Zero without a rate. */
  time: Schema.Struct({
    duration: Schema.Duration,
    atHourlyRate: Schema.BigDecimal,
  }),
  /** The Project's Spend Shares: exact for Spend paid for the Project, estimated when split by time. */
  spend: Schema.Struct({
    exact: Schema.BigDecimal,
    estimated: Schema.BigDecimal,
  }),
});

export type ProjectBurn = typeof ProjectBurn.Type;

/** What a Project has spent so far: its time and its Spend. */
export function projectBurnSpent({
  time,
  spend,
}: ProjectBurn): BigDecimal.BigDecimal {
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
  spends,
  timeEntries,
}: {
  readonly currency: CurrencyCode;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projects: ReadonlyArray<Pick<Project, "id" | "clientId">>;
  readonly projectBudgets: ReadonlyArray<ProjectBudget>;
  readonly spends: ReadonlyArray<Spend>;
  readonly timeEntries: ReadonlyArray<
    Pick<TimeEntry, "workspaceMemberId" | "startedAt" | "stoppedAt"> & {
      readonly projectId: ProjectId;
    }
  >;
}): ReadonlyArray<ProjectBurn> {
  const spendSharesByProject = Array.groupBy(
    spends.flatMap(
      (spend) => allocateSpend(spend, timeEntries, currency).shares
    ),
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

    const projectSpendShares = spendSharesByProject[projectId] ?? [];

    const hourlyRate = effectiveHourlyRate(hourlyRates, {
      projectId,
      clientId,
    });

    return {
      projectId,
      budget: budgetByProject.get(projectId) ?? null,
      time: {
        duration: Array.reduce(
          entryDurations,
          Duration.zero,
          (total, entryDuration) => Duration.sum(total, entryDuration)
        ),
        // Each Time Entry rounds alone, as in a report, so both show the same amount.
        atHourlyRate: BigDecimal.sumAll(
          hourlyRate === null
            ? []
            : entryDurations.map((entryDuration) =>
                amountAtHourlyRate(entryDuration, hourlyRate, currency)
              )
        ),
      },
      spend: {
        exact: BigDecimal.sumAll(
          projectSpendShares
            .filter(({ isEstimate }) => !isEstimate)
            .map(({ amount }) => amount)
        ),
        estimated: BigDecimal.sumAll(
          projectSpendShares
            .filter(({ isEstimate }) => isEstimate)
            .map(({ amount }) => amount)
        ),
      },
    };
  });
}
