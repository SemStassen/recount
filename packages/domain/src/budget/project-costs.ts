import type { ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { BigDecimal, Duration } from "effect";

import { amountForTime, budgetHealth, effectiveCostRate } from "#billing";
import type {
  BudgetHealth,
  CostRate,
  CurrencyCode,
  ProjectBudget,
  ProjectBudgetAmount,
} from "#billing";
import { allocateSpend } from "#spend";
import type { ProjectTime, Spend } from "#spend";

interface ProjectMemberTime {
  readonly projectId: ProjectId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly duration: Duration.Duration;
}

/** A Spend with the Project time of its Workspace Member in its period, which splits it. */
type SpendWithMemberTime = Pick<Spend, "target" | "amount"> & {
  readonly memberTime: ReadonlyArray<ProjectTime>;
};

export interface ProjectCostBudget {
  readonly amount: ProjectBudgetAmount;
  readonly health: BudgetHealth;
}

export interface ProjectCost {
  readonly projectId: ProjectId;
  readonly budget: ProjectCostBudget | null;
  /** Tracked time at each Workspace Member's Cost Rate. */
  readonly timeCost: BigDecimal.BigDecimal;
  /** Tracked time of Workspace Members without a Cost Rate, which `timeCost` leaves out. */
  readonly uncostedDuration: Duration.Duration;
  readonly spend: BigDecimal.BigDecimal;
  /** The part of `spend` split from Workspace Members' Spend by their time. */
  readonly estimatedSpend: BigDecimal.BigDecimal;
  readonly spent: BigDecimal.BigDecimal;
}

const zero = BigDecimal.fromBigInt(0n);

/**
 * What each Project with time, Spend or a Project Budget has burned:
 * its time at each Workspace Member's Cost Rate plus its Spend.
 */
export function makeProjectCosts({
  currency,
  costRates,
  projectBudgets,
  projectTime,
  spends,
}: {
  readonly currency: CurrencyCode;
  readonly costRates: ReadonlyArray<CostRate>;
  readonly projectBudgets: ReadonlyArray<ProjectBudget>;
  readonly projectTime: ReadonlyArray<ProjectMemberTime>;
  readonly spends: ReadonlyArray<SpendWithMemberTime>;
}): ReadonlyArray<ProjectCost> {
  const shares = spends.flatMap(
    (spend) => allocateSpend(spend, spend.memberTime, currency).shares
  );

  const budgets = new Map(
    projectBudgets.map(({ projectId, amount }) => [projectId, amount])
  );

  const projectIds = new Set([
    ...projectTime.map(({ projectId }) => projectId),
    ...budgets.keys(),
    ...shares.map(({ projectId }) => projectId),
  ]);

  return [...projectIds].map((projectId) => {
    let timeCost = zero;
    let uncostedDuration = Duration.zero;

    for (const time of projectTime) {
      if (time.projectId !== projectId) {
        continue;
      }

      const costRate = effectiveCostRate(costRates, time.workspaceMemberId);

      if (costRate === null) {
        uncostedDuration = Duration.sum(uncostedDuration, time.duration);
      } else {
        timeCost = BigDecimal.sum(
          timeCost,
          amountForTime(time.duration, costRate, currency)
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

    const spent = BigDecimal.sum(timeCost, spend);
    const budget = budgets.get(projectId);

    return {
      projectId,
      budget:
        budget === undefined
          ? null
          : { amount: budget, health: budgetHealth(budget, spent) },
      timeCost,
      uncostedDuration,
      spend,
      estimatedSpend,
      spent,
    };
  });
}
