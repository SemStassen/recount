import { BigDecimal, Exit, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { ProjectBudgetInput } from "../../src/lib/amount-input.ts";

const decode = (text: string) => {
  const exit = Schema.decodeExit(ProjectBudgetInput)(text);

  if (Exit.isFailure(exit)) {
    return "refused";
  }

  return exit.value === null ? null : BigDecimal.format(exit.value);
};

describe(ProjectBudgetInput, () => {
  it.each([
    ["85.50", "85.5"],
    ["85,50", "85.5"],
    [" 85,5 ", "85.5"],
    ["", null],
    ["1,000", "refused"],
    ["85.505", "refused"],
    ["0", "refused"],
  ])("reads %j as %j", (text, expected) => {
    expect(decode(text)).toBe(expected);
  });
});
