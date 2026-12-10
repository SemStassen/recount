import { DateTime, Option, Schema } from "effect";

import { opaqueIdentifier } from "./parsed-event.ts";
import type { ParsedAgentUsageEvent } from "./parsed-event.ts";

const NonNegativeNumber = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

const CodexUsage = Schema.Struct({
  input_tokens: Schema.optional(NonNegativeNumber),
  cached_input_tokens: Schema.optional(NonNegativeNumber),
  cache_write_input_tokens: Schema.optional(NonNegativeNumber),
  output_tokens: Schema.optional(NonNegativeNumber),
  total_tokens: Schema.optional(NonNegativeNumber),
});

const CodexSessionMetaLine = Schema.Struct({
  type: Schema.Literal("session_meta"),
  payload: Schema.Struct({
    id: Schema.optional(Schema.String),
    session_id: Schema.optional(Schema.String),
    cwd: Schema.optional(Schema.String),
  }),
});

const CodexTurnContextLine = Schema.Struct({
  type: Schema.Literal("turn_context"),
  payload: Schema.Struct({
    cwd: Schema.optional(Schema.String),
    model: Schema.optional(Schema.String),
  }),
});

const CodexTokenUsageRecordLine = Schema.Struct({
  type: Schema.Literal("token_usage_record"),
  timestamp: Schema.String,
  payload: Schema.Struct({
    response_id: Schema.optional(Schema.String),
    turn_id: Schema.optional(Schema.String),
    session_id: Schema.optional(Schema.String),
    thread_id: Schema.optional(Schema.String),
    model: Schema.optional(Schema.String),
    usage: CodexUsage,
  }),
});

const CodexTokenCountEventLine = Schema.Struct({
  type: Schema.Literal("event_msg"),
  timestamp: Schema.String,
  payload: Schema.Struct({
    type: Schema.Literal("token_count"),
    info: Schema.optional(
      Schema.NullOr(
        Schema.Struct({
          last_token_usage: Schema.optional(Schema.NullOr(CodexUsage)),
          total_token_usage: Schema.optional(Schema.NullOr(CodexUsage)),
        })
      )
    ),
  }),
});

const CodexKnownLine = Schema.Union([
  CodexSessionMetaLine,
  CodexTurnContextLine,
  CodexTokenUsageRecordLine,
  CodexTokenCountEventLine,
]).pipe(Schema.toTaggedUnion("type"));

const decodeCodexLine = Schema.decodeUnknownOption(
  Schema.fromJsonString(CodexKnownLine)
);

interface CumulativeCodexTotals {
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly cacheWriteTokens: number;
  readonly outputTokens: number;
  readonly totalTokens: number;
}

const zeroCumulativeTotals: CumulativeCodexTotals = {
  inputTokens: 0,
  cachedInputTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
};

function normalizeOpenAiUsage(usage: typeof CodexUsage.Type) {
  const rawInput = usage.input_tokens ?? 0;
  const cachedInputTokens = Math.min(rawInput, usage.cached_input_tokens ?? 0);

  const cacheWrite5mTokens = Math.min(
    Math.max(0, rawInput - cachedInputTokens),
    usage.cache_write_input_tokens ?? 0
  );

  // OpenAI reports cached_input_tokens as a subset of input_tokens.
  const inputTokens = Math.max(
    0,
    rawInput - cachedInputTokens - cacheWrite5mTokens
  );

  const outputTokens = usage.output_tokens ?? 0;

  return {
    inputTokens,
    cachedInputTokens,
    cacheWrite5mTokens,
    outputTokens,
  };
}

function hasPositiveTokens(usage: ReturnType<typeof normalizeOpenAiUsage>) {
  return (
    usage.inputTokens +
      usage.cachedInputTokens +
      usage.cacheWrite5mTokens +
      usage.outputTokens >
    0
  );
}

function toCumulativeTotals(
  usage: typeof CodexUsage.Type
): CumulativeCodexTotals {
  const inputTokens = usage.input_tokens ?? 0;
  const cachedInputTokens = usage.cached_input_tokens ?? 0;
  const cacheWriteTokens = usage.cache_write_input_tokens ?? 0;
  const outputTokens = usage.output_tokens ?? 0;

  return {
    inputTokens,
    cachedInputTokens,
    cacheWriteTokens,
    outputTokens,
    totalTokens: usage.total_tokens ?? inputTokens + outputTokens,
  };
}

function subtractCumulativeTotals(
  current: CumulativeCodexTotals,
  previous: CumulativeCodexTotals
): typeof CodexUsage.Type {
  return {
    input_tokens: Math.max(0, current.inputTokens - previous.inputTokens),
    cached_input_tokens: Math.max(
      0,
      current.cachedInputTokens - previous.cachedInputTokens
    ),
    cache_write_input_tokens: Math.max(
      0,
      current.cacheWriteTokens - previous.cacheWriteTokens
    ),
    output_tokens: Math.max(0, current.outputTokens - previous.outputTokens),
  };
}

interface CodexParserState {
  rawSessionId: string;
  currentCwd: string | undefined;
  currentModel: string;
  readonly usageRecords: Map<string, ParsedAgentUsageEvent>;
  readonly tokenCountFallbackEvents: Array<ParsedAgentUsageEvent>;
  lastCumulative: CumulativeCodexTotals;
  resetCount: number;
}

function applyUsageRecord(
  state: CodexParserState,
  record: typeof CodexTokenUsageRecordLine.Type
) {
  if (state.currentCwd === undefined) {
    return;
  }

  const at = DateTime.make(record.timestamp);

  if (Option.isNone(at)) {
    return;
  }

  const { payload } = record;
  const normalized = normalizeOpenAiUsage(payload.usage);

  if (!hasPositiveTokens(normalized)) {
    return;
  }

  const model =
    payload.model !== undefined && payload.model.trim().length > 0
      ? payload.model.trim()
      : state.currentModel;

  const sessionKey = payload.session_id ?? state.rawSessionId;
  const timingSource = payload.thread_id ?? sessionKey;

  const dedupeKey =
    payload.response_id ??
    `${sessionKey}:${payload.turn_id ?? ""}:${record.timestamp}`;

  state.usageRecords.set(dedupeKey, {
    eventId: opaqueIdentifier("codex-response", dedupeKey),
    sessionId: opaqueIdentifier("codex-session", sessionKey),
    timingKey: opaqueIdentifier("codex-timing", timingSource),
    provider: "codex",
    cwd: state.currentCwd,
    at: at.value,
    model,
    inputTokens: normalized.inputTokens,
    cachedInputTokens: normalized.cachedInputTokens,
    cacheWrite5mTokens: normalized.cacheWrite5mTokens,
    cacheWrite1hTokens: 0,
    outputTokens: normalized.outputTokens,
  });
}

function applyTokenCountFallback(
  state: CodexParserState,
  event: typeof CodexTokenCountEventLine.Type
) {
  if (state.currentCwd === undefined) {
    return;
  }

  const { info } = event.payload;

  if (info === null || info === undefined) {
    return;
  }

  const totalUsage = info.total_token_usage;

  if (totalUsage === null || totalUsage === undefined) {
    return;
  }

  const currentCumulative = toCumulativeTotals(totalUsage);

  // Codex can emit repeated token_count snapshots with unchanged totals.
  if (currentCumulative.totalTokens === state.lastCumulative.totalTokens) {
    return;
  }

  const didReset =
    currentCumulative.totalTokens < state.lastCumulative.totalTokens;

  const previous = didReset ? zeroCumulativeTotals : state.lastCumulative;

  if (didReset) {
    state.resetCount += 1;
  }

  const deltaUsage =
    info.last_token_usage ??
    subtractCumulativeTotals(currentCumulative, previous);

  const at = DateTime.make(event.timestamp);

  if (Option.isNone(at)) {
    return;
  }

  const normalized = normalizeOpenAiUsage(deltaUsage);
  state.lastCumulative = currentCumulative;

  if (!hasPositiveTokens(normalized)) {
    return;
  }

  const dedupeKey = `${state.rawSessionId}:r${state.resetCount}:${currentCumulative.totalTokens}`;

  state.tokenCountFallbackEvents.push({
    eventId: opaqueIdentifier("codex-count", dedupeKey),
    sessionId: opaqueIdentifier("codex-session", state.rawSessionId),
    timingKey: opaqueIdentifier("codex-timing", state.rawSessionId),
    provider: "codex",
    cwd: state.currentCwd,
    at: at.value,
    model: state.currentModel,
    inputTokens: normalized.inputTokens,
    cachedInputTokens: normalized.cachedInputTokens,
    cacheWrite5mTokens: normalized.cacheWrite5mTokens,
    cacheWrite1hTokens: 0,
    outputTokens: normalized.outputTokens,
  });
}

function applyCodexLine(
  state: CodexParserState,
  line: typeof CodexKnownLine.Type
) {
  CodexKnownLine.match(line, {
    session_meta: ({ payload }) => {
      state.rawSessionId =
        payload.id ?? payload.session_id ?? state.rawSessionId;

      if (payload.cwd !== undefined && payload.cwd.trim().length > 0) {
        state.currentCwd = payload.cwd;
      }
    },
    turn_context: ({ payload }) => {
      if (payload.cwd !== undefined && payload.cwd.trim().length > 0) {
        state.currentCwd = payload.cwd;
      }

      if (payload.model !== undefined && payload.model.trim().length > 0) {
        state.currentModel = payload.model.trim();
      }
    },
    token_usage_record: (record) => {
      applyUsageRecord(state, record);
    },
    event_msg: (event) => {
      applyTokenCountFallback(state, event);
    },
  });
}

function isRelevantCodexLine(trimmed: string): boolean {
  return (
    trimmed.includes('"token_usage_record"') ||
    trimmed.includes('"token_count"') ||
    trimmed.includes('"turn_context"') ||
    trimmed.includes('"session_meta"')
  );
}

/**
 * Newer Codex rollouts emit both `token_usage_record` and `event_msg:token_count`; preferring
 * deduplicated `token_usage_record` entries avoids double-counting while keeping support for older
 * sessions.
 */
export function parseCodexSessionContent(
  content: string,
  fallbackSessionKey: string
): ReadonlyArray<ParsedAgentUsageEvent> {
  const state: CodexParserState = {
    rawSessionId: fallbackSessionKey,
    currentCwd: undefined,
    currentModel: "unknown",
    usageRecords: new Map(),
    tokenCountFallbackEvents: [],
    lastCumulative: zeroCumulativeTotals,
    resetCount: 0,
  };

  for (const rawLine of content.split("\n")) {
    const trimmed = rawLine.trim();

    if (trimmed.length === 0 || !isRelevantCodexLine(trimmed)) {
      continue;
    }

    const decoded = decodeCodexLine(trimmed);

    if (Option.isSome(decoded)) {
      applyCodexLine(state, decoded.value);
    }
  }

  return state.usageRecords.size > 0
    ? [...state.usageRecords.values()]
    : state.tokenCountFallbackEvents;
}
