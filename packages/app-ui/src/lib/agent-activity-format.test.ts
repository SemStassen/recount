import { describe, expect, it } from "@effect/vitest";
import { BigDecimal } from "effect";

import {
  formatAgentSpendNotes,
  formatEstimateLabel,
} from "./agent-activity-format.ts";

describe("agent activity formatting", () => {
  it("formats privacy-safe Spend notes with only provider, session count and token total", () => {
    const notes = formatAgentSpendNotes({
      provider: "claude-code",
      sessionCount: 3,
      tokens: {
        inputTokens: 100_000,
        cachedInputTokens: 900_000,
        cacheWriteTokens: 200_000,
        outputTokens: 50_000,
        totalTokens: 1_250_000,
        unpricedTokens: 0,
      },
    });

    expect(notes).toContain("Claude Code");
    expect(notes).toContain("3 sessions");
    expect(notes).toContain("tokens");
  });

  it("marks partial estimates when some usage has no model price", () => {
    expect(
      formatEstimateLabel({
        estimatedListPriceUsd: BigDecimal.make(1420n, 2),
        hasUnpricedModels: true,
      })
    ).toContain("some usage has no price");

    expect(
      formatEstimateLabel(
        {
          estimatedListPriceUsd: BigDecimal.make(1420n, 2),
          hasUnpricedModels: true,
        },
        { isCompact: true }
      )
    ).toMatch(/\+$/u);

    expect(
      formatEstimateLabel({
        estimatedListPriceUsd: null,
        hasUnpricedModels: true,
      })
    ).toBe("No price for this model");
  });
});
