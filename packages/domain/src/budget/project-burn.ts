import type { ClientId, ProjectId } from "@recount/kernel";
import { BigDecimal, Duration } from "effect";

import { amountForTime, effectiveHourlyRate } from "#billing";
import type {
  CurrencyCode,
  HourlyRate,
  ProjectBudget,
  ProjectBudgetAmount,
} from "#billing";
import { allocateSpend } from "#spend";
import type { ProjectTime, Spend } from "#spend";

interface ProjectClientTime extends ProjectTime {
  readonly clientId: ClientId | null;
}

/** A Spend with the Project time of its Workspace Member in its period, which splits it. */
type SpendWithMemberTime = Pick<Spend, "target" | "amount"> & {
  readonly memberTime: ReadonlyArray<ProjectTime>;
};

export interface ProjectBurn {
  readonly projectId: ProjectId;
  readonly budget: ProjectBudgetAmount | null;
  /** Tracked time at the Project's effective Hourly Rate, billable or not. */
  readonly timeAmount: BigDecimal.BigDecimal;
  /** Tracked time that no Hourly Rate prices, which `timeAmount` leaves out. */
  readonly unpricedDuration: Duration.Duration;
  readonly spend: BigDecimal.BigDecimal;
  /** The part of `spend` split from Workspace Members' Spend by their time. */
  readonly estimatedSpend: BigDecimal.BigDecimal;
  readonly spent: BigDecimal.BigDecimal;
  /** False without a budget. */
  readonly isOverspent: boolean;
}

const zero = BigDecimal.fromBigInt(0n);

/**
 * What each Project with time, Spend or a Project Budget has burned:
 * its time at its effective Hourly Rate plus its Spend.
 */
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
  readonly projectTime: ReadonlyArray<ProjectClientTime>;
  readonly spends: ReadonlyArray<SpendWithMemberTime>;
}): ReadonlyArray<ProjectBurn> {
  const shares = spends.flatMap(
    (spend) => allocateSpend(spend, spend.memberTime, currency).shares
  );

  const budgets = new Map(
    projectBudgets.map(({ projectId, amount }) => [projectId, amount])
  );

  const times = new Map(projectTime.map((time) => [time.projectId, time]));

  const projectIds = new Set([
    ...times.keys(),
    ...budgets.keys(),
    ...shares.map(({ projectId }) => projectId),
  ]);

  return [...projectIds].map((projectId) => {
    const time = times.get(projectId);
    let timeAmount = zero;
    let unpricedDuration = Duration.zero;

    if (time !== undefined) {
      const hourlyRate = effectiveHourlyRate(hourlyRates, {
        projectId,
        clientId: time.clientId,
      });

      if (hourlyRate === null) {
        unpricedDuration = time.duration;
      } else {
        // Priced on the total time, so it can differ by cents from a report, which rounds each Time Entry.
        timeAmount = amountForTime(time.duration, hourlyRate, currency);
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
      timeAmount,
      unpricedDuration,
      spend,
      estimatedSpend,
      spent,
      isOverspent: budget !== null && BigDecimal.isGreaterThan(spent, budget),
    };
  });
}
