import { describe, expect, it } from "@effect/vitest";
import { generateUuid, WorkspaceMemberId } from "@recount/kernel";
import { BigDecimal, Schema } from "effect";

import { CostRate, CostRateTarget, effectiveCostRate } from "./cost-rate.ts";
import { HourlyRateAmountFromString } from "./hourly-rate.ts";

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const rate = (target: CostRateTarget, amount: string) =>
  CostRate.make({
    target,
    amount: Schema.decodeSync(HourlyRateAmountFromString)(amount),
  });

const workspaceRate = rate(CostRateTarget.cases.Workspace.make({}), "50");

const memberRate = rate(
  CostRateTarget.cases.WorkspaceMember.make({ workspaceMemberId }),
  "65"
);

describe(effectiveCostRate, () => {
  it.each([
    ["the Workspace Member's own rate", [workspaceRate, memberRate], "65"],
    ["the Workspace rate", [workspaceRate], "50"],
  ])("is %s when that is the most specific", (_, costRates, expected) => {
    const effective = effectiveCostRate(costRates, workspaceMemberId);

    expect(effective === null ? null : BigDecimal.format(effective)).toBe(
      expected
    );
  });

  it("is null when no rate applies", () => {
    expect(
      effectiveCostRate([memberRate], WorkspaceMemberId.make(generateUuid()))
    ).toBeNull();
  });
});
