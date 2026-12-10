import { BigDecimal } from "effect";

interface ModelRatePerMillion {
  readonly inputUsdMicrosPerMillion: bigint;
  readonly cachedInputUsdMicrosPerMillion: bigint;
  readonly cacheWrite5mUsdMicrosPerMillion: bigint;
  readonly cacheWrite1hUsdMicrosPerMillion: bigint;
  readonly outputUsdMicrosPerMillion: bigint;
}

const makeRate = ({
  inputUsd,
  cachedInputUsd,
  cacheWrite5mUsd,
  cacheWrite1hUsd,
  outputUsd,
}: {
  readonly inputUsd: number;
  readonly cachedInputUsd: number;
  readonly cacheWrite5mUsd: number;
  readonly cacheWrite1hUsd: number;
  readonly outputUsd: number;
}): ModelRatePerMillion => ({
  inputUsdMicrosPerMillion: BigInt(Math.round(inputUsd * 1_000_000)),
  cachedInputUsdMicrosPerMillion: BigInt(
    Math.round(cachedInputUsd * 1_000_000)
  ),
  cacheWrite5mUsdMicrosPerMillion: BigInt(
    Math.round(cacheWrite5mUsd * 1_000_000)
  ),
  cacheWrite1hUsdMicrosPerMillion: BigInt(
    Math.round(cacheWrite1hUsd * 1_000_000)
  ),
  outputUsdMicrosPerMillion: BigInt(Math.round(outputUsd * 1_000_000)),
});

interface ModelPricingRule {
  readonly matches: (normalizedModel: string) => boolean;
  readonly rate: ModelRatePerMillion;
}

const pricingRules: ReadonlyArray<ModelPricingRule> = [
  {
    matches: (model) =>
      model.startsWith("claude-opus-4-0") ||
      model.startsWith("claude-opus-4-1") ||
      model === "claude-opus-4",
    rate: makeRate({
      inputUsd: 15,
      cachedInputUsd: 1.5,
      cacheWrite5mUsd: 18.75,
      cacheWrite1hUsd: 30,
      outputUsd: 75,
    }),
  },
  {
    matches: (model) =>
      model.startsWith("claude-opus-4-5") ||
      model.startsWith("claude-opus-4-6") ||
      model.startsWith("claude-opus-5-"),
    rate: makeRate({
      inputUsd: 5,
      cachedInputUsd: 0.5,
      cacheWrite5mUsd: 6.25,
      cacheWrite1hUsd: 10,
      outputUsd: 25,
    }),
  },
  {
    matches: (model) =>
      model.startsWith("claude-sonnet-4") ||
      model.startsWith("claude-sonnet-5") ||
      model.startsWith("claude-3-5-sonnet") ||
      model.startsWith("claude-3-7-sonnet"),
    rate: makeRate({
      inputUsd: 3,
      cachedInputUsd: 0.3,
      cacheWrite5mUsd: 3.75,
      cacheWrite1hUsd: 6,
      outputUsd: 15,
    }),
  },
  {
    matches: (model) => model.startsWith("claude-3-5-haiku"),
    rate: makeRate({
      inputUsd: 0.8,
      cachedInputUsd: 0.08,
      cacheWrite5mUsd: 1,
      cacheWrite1hUsd: 1.6,
      outputUsd: 4,
    }),
  },
  {
    matches: (model) =>
      model.startsWith("claude-haiku-4") || model.startsWith("claude-haiku-5"),
    rate: makeRate({
      inputUsd: 1,
      cachedInputUsd: 0.1,
      cacheWrite5mUsd: 1.25,
      cacheWrite1hUsd: 2,
      outputUsd: 5,
    }),
  },
  {
    matches: (model) =>
      model.startsWith("gpt-5-nano") || model.startsWith("gpt-4.1-nano"),
    rate: makeRate({
      inputUsd: 0.05,
      cachedInputUsd: 0.005,
      cacheWrite5mUsd: 0.05,
      cacheWrite1hUsd: 0.05,
      outputUsd: 0.4,
    }),
  },
  {
    matches: (model) => model.startsWith("gpt-5-mini"),
    rate: makeRate({
      inputUsd: 0.25,
      cachedInputUsd: 0.025,
      cacheWrite5mUsd: 0.25,
      cacheWrite1hUsd: 0.25,
      outputUsd: 2,
    }),
  },
  {
    matches: (model) => model.startsWith("gpt-4.1-mini"),
    rate: makeRate({
      inputUsd: 0.4,
      cachedInputUsd: 0.1,
      cacheWrite5mUsd: 0.4,
      cacheWrite1hUsd: 0.4,
      outputUsd: 1.6,
    }),
  },
  {
    matches: (model) => model.startsWith("gpt-4o-mini"),
    rate: makeRate({
      inputUsd: 0.15,
      cachedInputUsd: 0.075,
      cacheWrite5mUsd: 0.15,
      cacheWrite1hUsd: 0.15,
      outputUsd: 0.6,
    }),
  },
  {
    matches: (model) =>
      model.startsWith("o4-mini") || model.startsWith("o3-mini"),
    rate: makeRate({
      inputUsd: 1.1,
      cachedInputUsd: 0.275,
      cacheWrite5mUsd: 1.1,
      cacheWrite1hUsd: 1.1,
      outputUsd: 4.4,
    }),
  },
  {
    matches: (model) =>
      model.startsWith("gpt-6.2-sol") || model.startsWith("gpt-6.1-sol"),
    rate: makeRate({
      inputUsd: 1,
      cachedInputUsd: 0.05,
      cacheWrite5mUsd: 1,
      cacheWrite1hUsd: 1,
      outputUsd: 5,
    }),
  },
  {
    matches: (model) =>
      model === "gpt-5" ||
      model.startsWith("gpt-5-2025") ||
      model.startsWith("gpt-5.1") ||
      model.startsWith("gpt-5-codex"),
    rate: makeRate({
      inputUsd: 1.25,
      cachedInputUsd: 0.125,
      cacheWrite5mUsd: 1.25,
      cacheWrite1hUsd: 1.25,
      outputUsd: 10,
    }),
  },
  {
    matches: (model) =>
      model.startsWith("gpt-5.2") ||
      model.startsWith("gpt-5.3") ||
      model.startsWith("gpt-5.4"),
    rate: makeRate({
      inputUsd: 1.75,
      cachedInputUsd: 0.175,
      cacheWrite5mUsd: 1.75,
      cacheWrite1hUsd: 1.75,
      outputUsd: 14,
    }),
  },
  {
    matches: (model) => model.startsWith("gpt-4.1") || model.startsWith("o3"),
    rate: makeRate({
      inputUsd: 2,
      cachedInputUsd: 0.5,
      cacheWrite5mUsd: 2,
      cacheWrite1hUsd: 2,
      outputUsd: 8,
    }),
  },
  {
    matches: (model) => model.startsWith("gpt-4o"),
    rate: makeRate({
      inputUsd: 2.5,
      cachedInputUsd: 1.25,
      cacheWrite5mUsd: 2.5,
      cacheWrite1hUsd: 2.5,
      outputUsd: 10,
    }),
  },
];

export interface TokenCostInput {
  readonly model: string;
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly cacheWrite5mTokens: number;
  readonly cacheWrite1hTokens: number;
  readonly outputTokens: number;
}

export function estimateEventListPriceUsd(
  input: TokenCostInput
): BigDecimal.BigDecimal | null {
  const normalized = input.model.trim().toLowerCase();
  const rule = pricingRules.find(({ matches }) => matches(normalized));

  if (rule === undefined) {
    return null;
  }

  const { rate } = rule;

  const totalPicoUsd =
    BigInt(Math.max(0, Math.round(input.inputTokens))) *
      rate.inputUsdMicrosPerMillion +
    BigInt(Math.max(0, Math.round(input.cachedInputTokens))) *
      rate.cachedInputUsdMicrosPerMillion +
    BigInt(Math.max(0, Math.round(input.cacheWrite5mTokens))) *
      rate.cacheWrite5mUsdMicrosPerMillion +
    BigInt(Math.max(0, Math.round(input.cacheWrite1hTokens))) *
      rate.cacheWrite1hUsdMicrosPerMillion +
    BigInt(Math.max(0, Math.round(input.outputTokens))) *
      rate.outputUsdMicrosPerMillion;

  return BigDecimal.normalize(BigDecimal.make(totalPicoUsd, 12));
}
