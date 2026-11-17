import type { ClientId, ProjectId } from "@recount/kernel";
import { Array, BigDecimal, Duration } from "effect";

import { amountForTime, effectiveHourlyRate } from "#billing";
import type { CurrencyCode, HourlyRate } from "#billing";
import { allocateSpend } from "#spend";
import type { ProjectTime, Spend } from "#spend";

import type { ProjectBudget, ProjectBudgetAmount } from "./project-budget.ts";

/** The Time Entries of one Project that have the same duration. */
interface ProjectEntryTime {
  readonly projectId: ProjectId;
  readonly clientId: ClientId | null;
  readonly entryDuration: Duration.Duration;
  readonly entryCount: number;
}

/** A Spend with the Project time of its Workspace Member in its period, which splits it. */
type SpendWithMemberTime = Pick<Spend, "target" | "amount"> & {
  readonly memberTime: ReadonlyArray<ProjectTime>;
};

export interface ProjectBurn {
  readonly projectId: ProjectId;
  readonly budget: ProjectBudgetAmount | null;
  readonly trackedDuration: Duration.Duration;
  /** Tracked time at the Project's effective Hourly Rate, billable or not. */
  readonly timeAmount: BigDecimal.BigDecimal;
  /** Tracked time that no Hourly Rate prices, which `timeAmount` leaves out. */
  readonly unpricedDuration: Duration.Duration;
  readonly spend: BigDecimal.BigDecimal;
  /** The part of `spend` split from Workspace Members' Spend by their time. */
  readonly estimatedSpend: BigDecimal.BigDecimal;
  readonly spent: BigDecimal.BigDecimal;
  readonly isOverspent: boolean;
}

const zero = BigDecimal.fromBigInt(0n);

export function makeProjectBurns({
  currency,
  hourlyRates,
  projectBudgets,
  projectTime,
  spends,
}: {
  readonly currency: CurrencyCode;
  readonly hourlyRates: ReadonlyArray<HourlyRate>;
  readonly projectBudgets: ReadonlyArray<ProjectBudget>;
  readonly projectTime: ReadonlyArray<ProjectEntryTime>;
  readonly spends: ReadonlyArray<SpendWithMemberTime>;
}): ReadonlyArray<ProjectBurn> {
  const shares = spends.flatMap(
    (spend) => allocateSpend(spend, spend.memberTime, currency).shares
  );

  const budgets = new Map(
    projectBudgets.map(({ projectId, amount }) => [projectId, amount])
  );

  const times = Array.groupBy(projectTime, ({ projectId }) => projectId);

  const projectIds = new Set([
    ...projectTime.map(({ projectId }) => projectId),
    ...budgets.keys(),
    ...shares.map(({ projectId }) => projectId),
  ]);

  return [...projectIds].map((projectId) => {
    let timeAmount = zero;
    let trackedDuration = Duration.zero;
    let unpricedDuration = Duration.zero;

    for (const time of times[projectId] ?? []) {
      const duration = Duration.times(time.entryDuration, time.entryCount);
      trackedDuration = Duration.sum(trackedDuration, duration);

      const hourlyRate = effectiveHourlyRate(hourlyRates, {
        projectId,
        clientId: time.clientId,
      });

      if (hourlyRate === null) {
        unpricedDuration = Duration.sum(unpricedDuration, duration);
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

    const projectShares = shares.filter(
      (share) => share.projectId === projectId
    );

    const spend = BigDecimal.sumAll(projectShares.map(({ amount }) => amount));

    const estimatedSpend = BigDecimal.sumAll(
      projectShares
        .filter(({ isEstimate }) => isEstimate)
        .map(({ amount }) => amount)
    );

    const spent = BigDecimal.sum(timeAmount, spend);
    const budget = budgets.get(projectId) ?? null;

    return {
      projectId,
      budget,
      trackedDuration,
      timeAmount,
      unpricedDuration,
      spend,
      estimatedSpend,
      spent,
      isOverspent: budget !== null && BigDecimal.isGreaterThan(spent, budget),
    };
  });
}
