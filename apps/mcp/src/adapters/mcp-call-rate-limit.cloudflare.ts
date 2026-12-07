import * as Cloudflare from "@alchemy.run/cloudflare";
import { McpCallRateLimit } from "@recount/runtime-server/ports";
import * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";

export const mcpCallRateLimitCloudflareLayer = Effect.gen(function* () {
  const runtimeContext = yield* Alchemy.RuntimeContext;

  // Every stage shares this counter: namespace IDs are per account.
  const binding = yield* Cloudflare.RateLimit("MCP_CALL_RATE_LIMIT", {
    namespaceId: 1003,
    simple: { limit: 120, period: 60 },
  });

  return Layer.succeed(
    McpCallRateLimit,
    McpCallRateLimit.of({
      allows: Effect.fn("McpCallRateLimit.allows")(
        function* (workspaceMemberId) {
          const { success } = yield* binding
            .limit({ key: workspaceMemberId })
            .pipe(
              Effect.orDie,
              Effect.provideService(Alchemy.RuntimeContext, runtimeContext)
            );

          return success;
        }
      ),
    })
  );
}).pipe(Effect.provide(Cloudflare.Workers.RateLimitBinding));
