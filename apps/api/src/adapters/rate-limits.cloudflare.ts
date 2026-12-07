import * as Cloudflare from "@alchemy.run/cloudflare";
import { RateLimits } from "@recount/runtime-server/ports";
import type { RateLimitName } from "@recount/runtime-server/ports";
import * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";

export const rateLimitsCloudflareLayer = Effect.gen(function* () {
  const runtimeContext = yield* Alchemy.RuntimeContext;

  // Every stage shares these counters: namespace IDs are per account.
  const bindings: Record<RateLimitName, Cloudflare.RateLimitClient> = {
    authEmail: yield* Cloudflare.RateLimit("AUTH_EMAIL_RATE_LIMIT", {
      namespaceId: 1001,
      simple: { limit: 5, period: 60 },
    }),
    mcpCall: yield* Cloudflare.RateLimit("MCP_CALL_RATE_LIMIT", {
      namespaceId: 1003,
      simple: { limit: 120, period: 60 },
    }),
    supportMessage: yield* Cloudflare.RateLimit("SUPPORT_MESSAGE_RATE_LIMIT", {
      namespaceId: 1002,
      simple: { limit: 3, period: 60 },
    }),
  };

  return Layer.succeed(
    RateLimits,
    RateLimits.of({
      allows: Effect.fn("RateLimits.allows")(function* (name, key) {
        const { success } = yield* bindings[name]
          .limit({ key })
          .pipe(
            Effect.orDie,
            Effect.provideService(Alchemy.RuntimeContext, runtimeContext)
          );

        return success;
      }),
    })
  );
}).pipe(Effect.provide(Cloudflare.Workers.RateLimitBinding));
