import {
  amountForTime,
  budgetHealth,
  effectiveCostRate,
} from "@recount/domain/billing";
import type {
  BudgetHealth,
  CurrencyCode,
  ProjectBudgetAmount,
} from "@recount/domain/billing";
import { allocateSpend } from "@recount/domain/spend";
import type { SpendAllocation } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { BigDecimal, Duration } from "effect";

import type { BillingView, ProjectMemberTime } from "#atoms/billing.ts";
import type { SpendView } from "#atoms/spends.ts";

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

export interface AllocatedSpend {
  readonly spend: SpendView;
  readonly allocation: SpendAllocation;
}

export interface ProjectCosts {
  readonly currency: CurrencyCode;
  readonly spends: ReadonlyArray<AllocatedSpend>;
  readonly forProject: (projectId: ProjectId) => ProjectCost;
}

const zero = BigDecimal.fromBigInt(0n);

export function makeProjectCosts({
  billing,
  projectTime,
  spends,
}: {
  readonly billing: BillingView;
  readonly projectTime: ReadonlyArray<ProjectMemberTime>;
  readonly spends: ReadonlyArray<SpendView>;
}): ProjectCosts {
  const { currency } = billing.settings;

  const allocatedSpends = spends.map((spend) => ({
    spend,
    allocation: allocateSpend(spend, spend.memberTime, currency),
  }));

  const budgets = new Map(
    billing.projectBudgets.map(({ projectId, amount }) => [projectId, amount])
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

        const costRate = effectiveCostRate(
          billing.costRates,
          time.workspaceMemberId
        );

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

/** What a Spend puts on one Project: zero when it puts nothing there. */
export function projectShare(
  allocation: SpendAllocation,
  projectId: ProjectId
): BigDecimal.BigDecimal {
  return BigDecimal.sumAll(
    allocation.shares
      .filter((share) => share.projectId === projectId)
      .map((share) => share.amount)
  );
}
