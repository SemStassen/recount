import { assert, describe, expect, it } from "@effect/vitest";
import { unionActiveDuration } from "@recount/app-ui/host";
import { BigDecimal, DateTime, Duration } from "effect";

import { computeSessionActivityTiming } from "../../src/main/agent-activity/active-duration.ts";
import { parseClaudeCodeSessionContent } from "../../src/main/agent-activity/claude-code-parser.ts";
import { parseCodexSessionContent } from "../../src/main/agent-activity/codex-parser.ts";
import { estimateEventListPriceUsd } from "../../src/main/agent-activity/pricing.ts";

describe("Claude Code parser", () => {
  it("deduplicates streaming chunks by message.id, keeps the first timestamp across midnight, and preserves agentId timing", () => {
    const content = [
      JSON.stringify({
        type: "assistant",
        timestamp: "2026-12-09T23:59:55.000Z",
        sessionId: "sess-1",
        agentId: "subagent-alpha",
        cwd: "/tmp/recount",
        message: {
          id: "msg-1",
          model: "claude-sonnet-5-5",
          content: [{ type: "text", text: "SECRET_PROMPT_SHOULD_NOT_LEAK" }],
          usage: {
            input_tokens: 100,
            cache_creation_input_tokens: 1000,
            cache_read_input_tokens: 5000,
            output_tokens: 50,
            cache_creation: {
              ephemeral_5m_input_tokens: 200,
              ephemeral_1h_input_tokens: 800,
            },
          },
        },
      }),
      JSON.stringify({
        type: "assistant",
        timestamp: "2026-12-10T00:00:04.000Z",
        sessionId: "sess-1",
        agentId: "subagent-alpha",
        cwd: "/tmp/recount",
        message: {
          id: "msg-1",
          model: "claude-sonnet-5-5",
          usage: {
            input_tokens: 100,
            cache_creation_input_tokens: 1000,
            cache_read_input_tokens: 5000,
            output_tokens: 400,
            cache_creation: {
              ephemeral_5m_input_tokens: 200,
              ephemeral_1h_input_tokens: 800,
            },
          },
        },
      }),
      JSON.stringify({
        type: "assistant",
        timestamp: "2026-12-10T00:00:05.000Z",
        sessionId: "sess-1",
        cwd: "/tmp/recount",
        message: {
          id: "msg-synth",
          model: "<synthetic>",
          usage: { input_tokens: 10, output_tokens: 10 },
        },
      }),
      '{"type":"assistant","truncated":true',
    ].join("\n");

    const events = parseClaudeCodeSessionContent(content, "fallback");

    expect(events).toHaveLength(1);
    expect(events[0]?.at).toStrictEqual(
      DateTime.makeUnsafe("2026-12-09T23:59:55.000Z")
    );
    expect(events[0]?.inputTokens).toBe(100);
    expect(events[0]?.cachedInputTokens).toBe(5000);
    expect(events[0]?.cacheWrite5mTokens).toBe(200);
    expect(events[0]?.cacheWrite1hTokens).toBe(800);
    expect(events[0]?.outputTokens).toBe(400);
    expect(events[0]?.model).toBe("claude-sonnet-5-5");
    expect(events[0]?.sessionId).not.toContain("sess-1");
    expect(events[0]?.timingKey).not.toBe(events[0]?.sessionId);
  });
});

describe("Codex parser", () => {
  it("prefers token_usage_record over event_msg token_count and subtracts cached input subset", () => {
    const content = [
      JSON.stringify({
        type: "session_meta",
        timestamp: "2026-12-09T11:00:00.000Z",
        payload: { id: "codex-1", cwd: "/tmp/recount" },
      }),
      JSON.stringify({
        type: "turn_context",
        timestamp: "2026-12-09T11:00:01.000Z",
        payload: { cwd: "/tmp/recount", model: "gpt-6.2-sol" },
      }),
      JSON.stringify({
        type: "token_usage_record",
        timestamp: "2026-12-09T11:00:05.000Z",
        payload: {
          response_id: "resp-1",
          model: "gpt-6.2-sol",
          usage: {
            input_tokens: 20_000,
            cached_input_tokens: 16_000,
            cache_write_input_tokens: 0,
            output_tokens: 500,
            total_tokens: 20_500,
          },
        },
      }),
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-12-09T11:00:06.000Z",
        payload: {
          type: "token_count",
          info: {
            last_token_usage: {
              input_tokens: 20_000,
              cached_input_tokens: 16_000,
              output_tokens: 500,
              total_tokens: 20_500,
            },
            total_token_usage: {
              input_tokens: 20_000,
              cached_input_tokens: 16_000,
              output_tokens: 500,
              total_tokens: 20_500,
            },
          },
        },
      }),
    ].join("\n");

    const events = parseCodexSessionContent(content, "fallback");

    expect(events).toHaveLength(1);
    expect(events[0]?.inputTokens).toBe(4000);
    expect(events[0]?.cachedInputTokens).toBe(16_000);
    expect(events[0]?.outputTokens).toBe(500);
    expect(events[0]?.model).toBe("gpt-6.2-sol");
  });

  it("computes cumulative deltas without quadratic inflation and handles counter resets when last_token_usage is absent", () => {
    const content = [
      JSON.stringify({
        type: "session_meta",
        timestamp: "2026-05-01T11:00:00.000Z",
        payload: { id: "legacy-cum", cwd: "/tmp/recount" },
      }),
      JSON.stringify({
        type: "turn_context",
        timestamp: "2026-05-01T11:00:01.000Z",
        payload: { model: "gpt-5" },
      }),
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-05-01T11:00:10.000Z",
        payload: {
          type: "token_count",
          info: {
            last_token_usage: null,
            total_token_usage: {
              input_tokens: 800,
              cached_input_tokens: 200,
              output_tokens: 200,
              total_tokens: 1000,
            },
          },
        },
      }),
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-05-01T11:00:11.000Z",
        payload: {
          type: "token_count",
          info: {
            last_token_usage: null,
            total_token_usage: {
              input_tokens: 800,
              cached_input_tokens: 200,
              output_tokens: 200,
              total_tokens: 1000,
            },
          },
        },
      }),
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-05-01T11:00:20.000Z",
        payload: {
          type: "token_count",
          info: {
            last_token_usage: null,
            total_token_usage: {
              input_tokens: 2000,
              cached_input_tokens: 1000,
              output_tokens: 500,
              total_tokens: 2500,
            },
          },
        },
      }),
      // Counter reset after restart starts fresh at 400 tokens.
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-05-01T11:01:00.000Z",
        payload: {
          type: "token_count",
          info: {
            last_token_usage: null,
            total_token_usage: {
              input_tokens: 300,
              cached_input_tokens: 100,
              output_tokens: 100,
              total_tokens: 400,
            },
          },
        },
      }),
    ].join("\n");

    const events = parseCodexSessionContent(content, "fallback");

    expect(events).toHaveLength(3);

    const totalTokens = events.reduce(
      (sum, event) =>
        sum + event.inputTokens + event.cachedInputTokens + event.outputTokens,
      0
    );

    expect(totalTokens).toBe(2900);
  });
});

describe("pricing and active duration", () => {
  it("prices known model families accurately and returns null for unknown models", () => {
    const sonnetPrice = estimateEventListPriceUsd({
      model: "claude-sonnet-5-5",
      inputTokens: 1_000_000,
      cachedInputTokens: 1_000_000,
      cacheWrite5mTokens: 1_000_000,
      cacheWrite1hTokens: 1_000_000,
      outputTokens: 1_000_000,
    });

    assert.ok(sonnetPrice !== null);
    expect(BigDecimal.format(sonnetPrice)).toBe("28.05");

    const solPrice = estimateEventListPriceUsd({
      model: "gpt-6.2-sol",
      inputTokens: 1_000_000,
      cachedInputTokens: 1_000_000,
      cacheWrite5mTokens: 0,
      cacheWrite1hTokens: 0,
      outputTokens: 1_000_000,
    });

    assert.ok(solPrice !== null);
    expect(BigDecimal.format(solPrice)).toBe("6.05");

    const unknownPrice = estimateEventListPriceUsd({
      model: "local-custom-llama-99b",
      inputTokens: 500_000,
      cachedInputTokens: 0,
      cacheWrite5mTokens: 0,
      cacheWrite1hTokens: 0,
      outputTokens: 100_000,
    });

    expect(unknownPrice).toBeNull();
  });

  it("caps idle gaps at 5 minutes, unions parallel intervals, and clamps single-turn floor to day bounds", () => {
    const firstSession = computeSessionActivityTiming([
      DateTime.makeUnsafe("2026-12-09T10:00:00Z"),
      DateTime.makeUnsafe("2026-12-09T10:03:00Z"),
      DateTime.makeUnsafe("2026-12-09T12:03:00Z"),
    ]);

    expect(Duration.toMinutes(firstSession.activeDuration)).toBe(4);

    const overlappingSession = computeSessionActivityTiming([
      DateTime.makeUnsafe("2026-12-09T10:01:00Z"),
      DateTime.makeUnsafe("2026-12-09T10:05:00Z"),
    ]);

    const combined = unionActiveDuration([
      ...firstSession.activeIntervals,
      ...overlappingSession.activeIntervals,
    ]);

    expect(Duration.toMinutes(combined)).toBe(6);

    const lateEvent = computeSessionActivityTiming(
      [DateTime.makeUnsafe("2026-12-09T23:59:50Z")],
      {
        start: DateTime.makeUnsafe("2026-12-09T00:00:00Z"),
        end: DateTime.makeUnsafe("2026-12-10T00:00:00Z"),
      }
    );

    expect(Duration.toSeconds(lateEvent.activeDuration)).toBe(10);
  });
});
