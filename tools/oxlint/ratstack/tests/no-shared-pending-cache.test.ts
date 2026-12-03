import { describe } from "@effect/vitest";

import { ruleTester } from "../../recount/tests/rule-tester.ts";
import { noSharedPendingCacheRule } from "../rules/no-shared-pending-cache.ts";

describe("no-shared-pending-cache", () => {
  ruleTester.run(
    "forbids Effect.cached* at shared initialization scope",
    noSharedPendingCacheRule,
    {
      valid: [
        `import { Effect } from "effect";
        export const handleRequest = Effect.fn("handleRequest")(function* () {
          const load = yield* Effect.cached(Effect.succeed(1));
          return yield* load;
        });`,
        `import { Effect } from "effect";
        export default {
          async fetch() {
            return Effect.runPromise(Effect.cached(Effect.succeed(1)));
          },
        };`,
      ],
      invalid: [
        {
          code: `import { Effect } from "effect";
          export const shared = Effect.cached(Effect.succeed(1));`,
          errors: [{ messageId: "pendingCache" }],
        },
        {
          code: `import { Effect, Layer } from "effect";
          export const serviceLayer = Layer.effect(
            Service,
            Effect.gen(function* () {
              const load = yield* Effect.cachedWithTTL(Effect.succeed(1), "1 minute");
              return Service.of({ load });
            })
          );`,
          errors: [{ messageId: "pendingCache" }],
        },
      ],
    }
  );
});
