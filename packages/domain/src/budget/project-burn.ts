import { ProjectId } from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Schema } from "effect";

import { amountAtHourlyRate, effectiveHourlyRate } from "#billing";
import type { CurrencyCode, HourlyRate } from "#billing";
import type { Project } from "#project";
import { allocateSpends, SpendTarget } from "#spend";
import type { Spend, SpendAllocation, SpendShare } from "#spend";
import type { TimeEntry } from "#time-entry";

import { ProjectBudgetAmount } from "./project-budget.ts";
import type { ProjectBudget } from "./project-budget.ts";

export const ProjectBurn = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.NullOr(ProjectBudgetAmount),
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

export type ProjectBurn = typeof ProjectBurn.Type;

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

export function projectBudgetSpentRatio({
  budget,
  spent,
}: {
  readonly budget: ProjectBudgetAmount;
  readonly spent: BigDecimal.BigDecimal;
}): number {
  return BigDecimal.toNumberUnsafe(spent) / BigDecimal.toNumberUnsafe(budget);
}

function spendSharesByProject(
  spendAllocations: ReadonlyArray<SpendAllocation>
) {
  return Array.groupBy(
    spendAllocations.flatMap(({ shares }) => shares),
    ({ projectId }) => projectId
  );
}

function sumSpendShares(
  spendShares: ReadonlyArray<SpendShare> = []
): BigDecimal.BigDecimal {
  return BigDecimal.sumAll(spendShares.map(({ amount }) => amount));
}

export function makeProjectBurns({
  currency,
  hourlyRates,
  projects,
  projectBudgets,
  spends,
  timeEntries,
  timeZone,
}: {
  readonly currency: CurrencyCode;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projects: ReadonlyArray<Pick<Project, "id" | "clientId">>;
  readonly projectBudgets: ReadonlyArray<ProjectBudget>;
  readonly spends: ReadonlyArray<Spend>;
  readonly timeEntries: ReadonlyArray<
    Pick<TimeEntry, "workspaceMemberId" | "projectId" | "interval">
  >;
  readonly timeZone: DateTime.TimeZone;
}): ReadonlyArray<ProjectBurn> {
  const budgetByProject = new Map(
    projectBudgets.map(({ projectId, amount }) => [projectId, amount])
  );

  const durationsByProject = Array.groupBy(
    timeEntries.flatMap(({ projectId, interval }) =>
      projectId === null
        ? []
        : [
            {
              projectId,
              duration: DateTime.distance(
                interval.startedAt,
                interval.stoppedAt
              ),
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

  const exactSpendSharesByProject = spendSharesByProject(
    spendAllocations.filter(({ spend }) =>
      SpendTarget.guards.Project(spend.target)
    )
  );

  const estimatedSpendSharesByProject = spendSharesByProject(
    spendAllocations.filter(({ spend }) =>
      SpendTarget.guards.WorkspaceMember(spend.target)
    )
  );

  return projects.map(({ id: projectId, clientId }) => {
    const durations = (durationsByProject[projectId] ?? []).map(
      ({ duration }) => duration
    );

    const hourlyRate = effectiveHourlyRate(hourlyRates, {
      projectId,
      clientId,
    });

    return {
      projectId,
      budget: budgetByProject.get(projectId) ?? null,
      time: {
        duration: Array.reduce(durations, Duration.zero, (total, duration) =>
          Duration.sum(total, duration)
        ),
        // Each Time Entry rounds alone, as in a report, so both show the same amount.
        atHourlyRate:
          hourlyRate === null
            ? BigDecimal.fromBigInt(0n)
            : BigDecimal.sumAll(
                durations.map((duration) =>
                  amountAtHourlyRate(duration, hourlyRate, currency)
                )
              ),
      },
      spend: {
        exact: sumSpendShares(exactSpendSharesByProject[projectId]),
        estimated: sumSpendShares(estimatedSpendSharesByProject[projectId]),
      },
    };
  });
}
