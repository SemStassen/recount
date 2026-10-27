import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Context, Effect, Layer } from "effect";

type RateLimitName = "authEmail" | "authIp" | "supportMessage";

interface RateLimitsShape {
  /** Counts one request for the key. Succeeds with `false` when the key is over its limit. */
  readonly allows: (name: RateLimitName, key: string) => Effect.Effect<boolean>;
}

// Cloudflare counts each key per location, with eventual consistency. This
// stops repeated requests from one client, not a distributed attack.
export class RateLimits extends Context.Service<RateLimits, RateLimitsShape>()(
  "@recount/api/RateLimits"
) {
  /** Binds the limits to the Worker and returns the layer for its invocations. */
  static readonly layer = Effect.gen(function* () {
    const runtimeContext = yield* Alchemy.RuntimeContext;

    // Namespace IDs are unique per Cloudflare account, so every stage shares the counters.
    const bindings: Record<RateLimitName, Cloudflare.RateLimitClient> = {
      authEmail: yield* Cloudflare.RateLimit("AUTH_EMAIL_RATE_LIMIT", {
        namespaceId: 1001,
        simple: { limit: 5, period: 60 },
      }),
      authIp: yield* Cloudflare.RateLimit("AUTH_IP_RATE_LIMIT", {
        namespaceId: 1002,
        simple: { limit: 20, period: 60 },
      }),
      supportMessage: yield* Cloudflare.RateLimit(
        "SUPPORT_MESSAGE_RATE_LIMIT",
        { namespaceId: 1003, simple: { limit: 3, period: 60 } }
      ),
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
}
