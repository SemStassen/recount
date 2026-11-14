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
import type { ProjectTime, Spend, SpendAllocation } from "#spend";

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

export interface AllocatedSpend<S extends SpendWithMemberTime> {
  readonly spend: S;
  readonly allocation: SpendAllocation;
}

export interface ProjectCosts<S extends SpendWithMemberTime> {
  /** The currency of every amount. */
  readonly currency: CurrencyCode;
  readonly spends: ReadonlyArray<AllocatedSpend<S>>;
  readonly forProject: (projectId: ProjectId) => ProjectCost;
}

const zero = BigDecimal.fromBigInt(0n);

/** What a Project Budget has burned: its time at each Workspace Member's Cost Rate plus its Spend. */
export function makeProjectCosts<S extends SpendWithMemberTime>({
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
  readonly spends: ReadonlyArray<S>;
}): ProjectCosts<S> {
  const allocatedSpends = spends.map((spend) => ({
    spend,
    allocation: allocateSpend(spend, spend.memberTime, currency),
  }));

  const budgets = new Map(
    projectBudgets.map(({ projectId, amount }) => [projectId, amount])
  );

  return {
    currency,
    spends: allocatedSpends,
    forProject: (projectId) => {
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

      const shares = allocatedSpends.flatMap(({ allocation }) =>
        allocation.shares.filter((share) => share.projectId === projectId)
      );

      const spend = BigDecimal.sumAll(shares.map((share) => share.amount));

      const estimatedSpend = BigDecimal.sumAll(
        shares.filter((share) => share.isEstimate).map((share) => share.amount)
      );

      const spent = BigDecimal.sum(timeCost, spend);
      const budget = budgets.get(projectId);

      return {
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
    },
  };
}
