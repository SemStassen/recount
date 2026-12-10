import { Context } from "effect";
import type { Effect } from "effect";

export type RateLimitName = "authEmail" | "mcpCall" | "supportMessage";

interface RateLimitsShape {
  /** False once the key has used up the limit. */
  readonly allows: (name: RateLimitName, key: string) => Effect.Effect<boolean>;
}

export class RateLimits extends Context.Service<RateLimits, RateLimitsShape>()(
  "@recount/runtime-server/RateLimits"
) {}
