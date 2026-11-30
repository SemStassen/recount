import { describe } from "@effect/vitest";

import { ruleTester } from "../../recount/tests/rule-tester.ts";
import { noSleepInLoopRule } from "../rules/no-sleep-in-loop.ts";

describe("no-sleep-in-loop", () => {
  ruleTester.run(
    "forbids yielding Effect.sleep inside loops",
    noSleepInLoopRule,
    {
      valid: [
        `import { Effect } from "effect";
        const sample = Effect.gen(function* () {
          yield* Effect.sleep("10 seconds");
        }).pipe(Effect.forever);`,
        `import { Effect } from "effect";
        const delayed = items.map(() => Effect.gen(function* () {
          yield* Effect.sleep("1 second");
        }));`,
      ],
      invalid: [
        {
          code: `import { Effect } from "effect";
          const poll = Effect.gen(function* () {
            while (isPending()) {
              yield* Effect.sleep("1 second");
            }
          });`,
          errors: [{ messageId: "sleepInLoop" }],
        },
        {
          code: `import * as Effect from "effect/Effect";
          const retry = Effect.gen(function* () {
            for (let attempt = 0; attempt < 3; attempt += 1) {
              yield* Effect.sleep("500 millis");
            }
          });`,
          errors: [{ messageId: "sleepInLoop" }],
        },
      ],
    }
  );
});
