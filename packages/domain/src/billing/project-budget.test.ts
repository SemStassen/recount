import { describe, expect, it } from "@effect/vitest";
import { BigDecimal, Schema } from "effect";

import {
  budgetHealth,
  ProjectBudgetAmountFromString,
} from "./project-budget.ts";

const budget = Schema.decodeSync(ProjectBudgetAmountFromString)("1000");

describe(budgetHealth, () => {
  it.each([
    ["799.99", "onTrack"],
    ["800", "nearlySpent"],
    ["1000", "nearlySpent"],
    ["1000.01", "overspent"],
  ])("is %s spent: %s", (spent, expected) => {
    expect(budgetHealth(budget, BigDecimal.fromStringUnsafe(spent))).toBe(
      expected
    );
  });
});
