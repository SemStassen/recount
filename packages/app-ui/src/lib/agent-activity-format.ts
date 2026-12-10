import { CurrencyCode } from "@recount/domain/billing";
import { BigDecimal } from "effect";

import { agentProviderLabels } from "#host/agent-activity.ts";
import type {
  AgentSpendCandidate,
  AgentTokenUsage,
} from "#host/agent-activity.ts";

import { formatDayRange } from "./date-time-format.ts";
import { makeMoneyFormat } from "./make-money-format.ts";

const usdCurrencyCode = CurrencyCode.make("USD");

const compactTokenFormat = new Intl.NumberFormat(undefined, {
  notation: "compact",
  maximumFractionDigits: 1,
});

const integerFormat = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 0,
});

export function formatTokenCount(tokens: number): string {
  if (tokens < 1000) {
    return integerFormat.format(tokens);
  }

  return compactTokenFormat.format(tokens);
}

function formatUsdListPrice(amount: BigDecimal.BigDecimal): string {
  return makeMoneyFormat(usdCurrencyCode).format(amount);
}

export function formatEstimateLabel(
  estimate: {
    readonly estimatedListPriceUsd: BigDecimal.BigDecimal | null;
    readonly hasUnpricedModels: boolean;
  },
  options?: { readonly isCompact?: boolean }
): string {
  if (estimate.estimatedListPriceUsd === null) {
    return "No price for this model";
  }

  const formatted = `≈ ${formatUsdListPrice(estimate.estimatedListPriceUsd)}`;

  if (options?.isCompact === true) {
    return estimate.hasUnpricedModels ? `${formatted}+` : formatted;
  }

  if (estimate.hasUnpricedModels) {
    return `${formatted} · some usage has no price`;
  }

  return formatted;
}

export function formatWorkspaceDay(day: string): string {
  return formatDayRange({ firstDay: day, lastDay: day });
}

export function formatAgentSpendNotes(
  candidate: Pick<AgentSpendCandidate, "provider" | "sessionCount" | "tokens">
): string {
  const providerLabel = agentProviderLabels[candidate.provider];
  const sessionWord = candidate.sessionCount === 1 ? "session" : "sessions";

  return `${providerLabel} · ${candidate.sessionCount} ${sessionWord} · ${formatTokenCount(candidate.tokens.totalTokens)} tokens`;
}

export function sumAgentTokenUsage(
  items: ReadonlyArray<AgentTokenUsage>
): AgentTokenUsage {
  let inputTokens = 0;
  let cachedInputTokens = 0;
  let cacheWriteTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  let unpricedTokens = 0;

  for (const item of items) {
    inputTokens += item.inputTokens;
    cachedInputTokens += item.cachedInputTokens;
    cacheWriteTokens += item.cacheWriteTokens;
    outputTokens += item.outputTokens;
    totalTokens += item.totalTokens;
    unpricedTokens += item.unpricedTokens;
  }

  return {
    inputTokens,
    cachedInputTokens,
    cacheWriteTokens,
    outputTokens,
    totalTokens,
    unpricedTokens,
  };
}

export function sumEstimatedUsd(
  items: ReadonlyArray<{
    readonly estimatedListPriceUsd: BigDecimal.BigDecimal | null;
    readonly hasUnpricedModels: boolean;
  }>
) {
  let total = BigDecimal.fromBigInt(0n);
  let hasPriced = false;
  let hasUnpricedModels = false;

  for (const item of items) {
    if (item.hasUnpricedModels) {
      hasUnpricedModels = true;
    }

    if (item.estimatedListPriceUsd !== null) {
      hasPriced = true;
      total = BigDecimal.sum(total, item.estimatedListPriceUsd);
    }
  }

  return {
    estimatedListPriceUsd: hasPriced ? BigDecimal.normalize(total) : null,
    hasUnpricedModels,
  };
}
