import { DateTime, Option, Schema } from "effect";

import { opaqueIdentifier } from "./parsed-event.ts";
import type { ParsedAgentUsageEvent } from "./parsed-event.ts";

const NonNegativeNumber = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

const ClaudeCacheCreation = Schema.Struct({
  ephemeral_5m_input_tokens: Schema.optional(NonNegativeNumber),
  ephemeral_1h_input_tokens: Schema.optional(NonNegativeNumber),
});

const ClaudeUsage = Schema.Struct({
  input_tokens: Schema.optional(NonNegativeNumber),
  cache_creation_input_tokens: Schema.optional(NonNegativeNumber),
  cache_read_input_tokens: Schema.optional(NonNegativeNumber),
  output_tokens: Schema.optional(NonNegativeNumber),
  cache_creation: Schema.optional(Schema.NullOr(ClaudeCacheCreation)),
});

const ClaudeAssistantLine = Schema.Struct({
  type: Schema.Literal("assistant"),
  timestamp: Schema.String,
  sessionId: Schema.optional(Schema.String),
  agentId: Schema.optional(Schema.String),
  cwd: Schema.optional(Schema.String),
  message: Schema.Struct({
    id: Schema.String,
    model: Schema.String,
    usage: ClaudeUsage,
  }),
});

const ClaudeMetaLine = Schema.Struct({
  sessionId: Schema.optional(Schema.String),
  cwd: Schema.optional(Schema.String),
});

const decodeAssistantLine = Schema.decodeUnknownOption(
  Schema.fromJsonString(ClaudeAssistantLine)
);

const decodeMetaLine = Schema.decodeUnknownOption(
  Schema.fromJsonString(ClaudeMetaLine)
);

function nonEmptyTrimmed(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}

function extractClaudeTokens(usage: typeof ClaudeUsage.Type) {
  const inputTokens = usage.input_tokens ?? 0;
  const cachedInputTokens = usage.cache_read_input_tokens ?? 0;
  const outputTokens = usage.output_tokens ?? 0;
  const ephemeral5m = usage.cache_creation?.ephemeral_5m_input_tokens ?? 0;
  const ephemeral1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const hasSplitCacheWrite = ephemeral5m > 0 || ephemeral1h > 0;

  const cacheWrite5mTokens = hasSplitCacheWrite
    ? ephemeral5m
    : (usage.cache_creation_input_tokens ?? 0);

  const cacheWrite1hTokens = hasSplitCacheWrite ? ephemeral1h : 0;

  return {
    inputTokens,
    cachedInputTokens,
    cacheWrite5mTokens,
    cacheWrite1hTokens,
    outputTokens,
    totalTokens:
      inputTokens +
      cachedInputTokens +
      cacheWrite5mTokens +
      cacheWrite1hTokens +
      outputTokens,
  };
}

function toClaudeEvent(
  record: typeof ClaudeAssistantLine.Type,
  fallbackCwd: string | undefined,
  fallbackSessionId: string,
  previousAt: DateTime.Utc | undefined
): ParsedAgentUsageEvent | null {
  const { message } = record;
  const model = message.model.trim();

  if (model === "" || model === "<synthetic>") {
    return null;
  }

  const cwd = nonEmptyTrimmed(record.cwd) ?? fallbackCwd;

  if (cwd === undefined) {
    return null;
  }

  const parsedAt = DateTime.make(record.timestamp);

  if (Option.isNone(parsedAt)) {
    return null;
  }

  const tokens = extractClaudeTokens(message.usage);

  if (tokens.totalTokens <= 0) {
    return null;
  }

  const rawSessionId = nonEmptyTrimmed(record.sessionId) ?? fallbackSessionId;
  const agentId = nonEmptyTrimmed(record.agentId);

  const rawTimingId =
    agentId === undefined ? rawSessionId : `${rawSessionId}:${agentId}`;

  return {
    eventId: opaqueIdentifier("claude-code-msg", message.id),
    sessionId: opaqueIdentifier("claude-code-session", rawSessionId),
    timingKey: opaqueIdentifier("claude-code-timing", rawTimingId),
    provider: "claude-code",
    cwd,
    at: previousAt ?? parsedAt.value,
    model,
    inputTokens: tokens.inputTokens,
    cachedInputTokens: tokens.cachedInputTokens,
    cacheWrite5mTokens: tokens.cacheWrite5mTokens,
    cacheWrite1hTokens: tokens.cacheWrite1hTokens,
    outputTokens: tokens.outputTokens,
  };
}

/**
 * Streaming chunks share `message.id`, so keeping the last usage per ID with its first timestamp
 * prevents double-counting and keeps cross-midnight responses in one day bucket.
 */
export function parseClaudeCodeSessionContent(
  content: string,
  fallbackSessionKey: string
): ReadonlyArray<ParsedAgentUsageEvent> {
  let fallbackCwd: string | undefined;
  let fallbackSessionId: string | undefined;
  const byMessageId = new Map<string, ParsedAgentUsageEvent>();

  for (const rawLine of content.split("\n")) {
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      continue;
    }

    const isAssistantCandidate = trimmed.includes('"assistant"');

    if (
      !isAssistantCandidate &&
      fallbackCwd !== undefined &&
      fallbackSessionId !== undefined
    ) {
      continue;
    }

    if (fallbackCwd === undefined || fallbackSessionId === undefined) {
      const meta = decodeMetaLine(trimmed);

      if (Option.isSome(meta)) {
        fallbackCwd ??= nonEmptyTrimmed(meta.value.cwd);
        fallbackSessionId ??= nonEmptyTrimmed(meta.value.sessionId);
      }
    }

    if (!isAssistantCandidate) {
      continue;
    }

    const assistant = decodeAssistantLine(trimmed);

    if (Option.isNone(assistant)) {
      continue;
    }

    const previous = byMessageId.get(assistant.value.message.id);

    const event = toClaudeEvent(
      assistant.value,
      fallbackCwd,
      fallbackSessionId ?? fallbackSessionKey,
      previous?.at
    );

    if (event !== null) {
      byMessageId.set(assistant.value.message.id, event);
    }
  }

  return [...byMessageId.values()];
}
