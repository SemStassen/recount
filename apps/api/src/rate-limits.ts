import type * as Cloudflare from "alchemy/Cloudflare";
import { Context, Effect, Layer } from "effect";

type RateLimitName = "authEmail" | "authIp" | "supportMessage";

type CloudflareRateLimit = Effect.Success<Cloudflare.RateLimitClient["raw"]>;

interface RateLimitsShape {
  /** Counts one request for the key. Succeeds with `false` when the key is over its limit. */
  readonly allows: (name: RateLimitName, key: string) => Effect.Effect<boolean>;
}

// Cloudflare counts each key per location, with eventual consistency. This
// stops repeated requests from one client, not a distributed attack.
export class RateLimits extends Context.Service<RateLimits, RateLimitsShape>()(
  "@recount/api/RateLimits"
) {
  static readonly layer = (
    rateLimits: Record<RateLimitName, CloudflareRateLimit>
  ) =>
    Layer.succeed(
      RateLimits,
      RateLimits.of({
        allows: Effect.fn("RateLimits.allows")(function* (name, key) {
          const { success } = yield* Effect.promise(
            async () => await rateLimits[name].limit({ key })
          );

          return success;
        }),
      })
    );
}
