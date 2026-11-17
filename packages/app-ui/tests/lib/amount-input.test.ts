import { CurrencyCode } from "@recount/domain/billing";
import { BigDecimal, Exit, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { makeAmountInputs } from "../../src/lib/amount-input.ts";

const decodeBudget = (currency: string, text: string) => {
  const exit = Schema.decodeExit(
    makeAmountInputs(CurrencyCode.make(currency)).ProjectBudgetInput
  )(text);

  if (Exit.isFailure(exit)) {
    return "refused";
  }

  return exit.value === null ? null : BigDecimal.format(exit.value);
};

describe(makeAmountInputs, () => {
  it.each([
    ["EUR", "85.50", "85.5"],
    ["EUR", "85,50", "85.5"],
    ["EUR", " 85,5 ", "85.5"],
    ["EUR", "", null],
    ["EUR", "1,000", "refused"],
    ["EUR", "1.000", "refused"],
    ["EUR", "0", "refused"],
    ["KWD", "1,250", "1.25"],
    ["KWD", "1.2505", "refused"],
    ["JPY", "1500", "1500"],
    ["JPY", "1500.5", "refused"],
  ])("reads %s %j as %j", (currency, text, expected) => {
    expect(decodeBudget(currency, text)).toBe(expected);
  });
});
