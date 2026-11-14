import { WorkspaceMemberId } from "@recount/kernel";
import { Equal, Schema } from "effect";

import { HourlyRateAmount } from "./hourly-rate.ts";

export const CostRateTarget = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("WorkspaceMember", {
    workspaceMemberId: WorkspaceMemberId,
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type CostRateTarget = typeof CostRateTarget.Type;

export const CostRate = Schema.Struct({
  target: CostRateTarget,
  amount: HourlyRateAmount,
});

export type CostRate = typeof CostRate.Type;

/** The rate set on this target itself, not one it inherits. */
export function ownCostRate(
  costRates: ReadonlyArray<CostRate>,
  target: CostRateTarget
): HourlyRateAmount | null {
  return (
    costRates.find((costRate) => Equal.equals(costRate.target, target))
      ?.amount ?? null
  );
}

/** The Workspace Member's own rate, then the Workspace's. */
export function effectiveCostRate(
  costRates: ReadonlyArray<CostRate>,
  workspaceMemberId: WorkspaceMemberId
): HourlyRateAmount | null {
  return (
    ownCostRate(
      costRates,
      CostRateTarget.cases.WorkspaceMember.make({ workspaceMemberId })
    ) ?? ownCostRate(costRates, CostRateTarget.cases.Workspace.make({}))
  );
}
