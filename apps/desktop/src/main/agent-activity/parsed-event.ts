import type { AgentProvider } from "@recount/app-ui/host";
import type { DateTime } from "effect";

export interface ParsedAgentUsageEvent {
  readonly eventId: string;
  readonly sessionId: string;
  readonly timingKey: string;
  readonly provider: AgentProvider;
  readonly cwd: string;
  readonly at: DateTime.Utc;
  readonly model: string;
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly cacheWrite5mTokens: number;
  readonly cacheWrite1hTokens: number;
  readonly outputTokens: number;
}

const modulus64 = 18_446_744_073_709_551_616n;

function rollingHash64(input: string, seed: bigint, prime: bigint): string {
  let hash = seed;

  for (const character of input) {
    const codePoint = character.codePointAt(0) ?? 0;
    hash = (hash * prime + BigInt(codePoint + 1)) % modulus64;
  }

  return hash.toString(16).padStart(16, "0");
}

export function opaqueIdentifier(namespace: string, raw: string): string {
  const payload = `${namespace}:${raw}`;

  return (
    rollingHash64(
      payload,
      0xcb_f2_9c_e4_84_22_23_25n,
      0x00_00_01_00_00_00_01_b3n
    ) +
    rollingHash64(
      payload,
      0x84_22_23_25_cb_f2_9c_e4n,
      0x00_00_01_00_00_00_01_63n
    )
  );
}
