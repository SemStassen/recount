import { describe } from "@effect/vitest";

import { noInlineServiceYieldRule } from "../rules/no-inline-service-yield.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-inline-service-yield", () => {
  describe("rejects members read straight off a yielded service", () => {
    ruleTester.run("no-inline-service-yield", noInlineServiceYieldRule, {
      valid: [
        `const run = Effect.gen(function* () { const store = yield* Store; return yield* store.get; });`,
        `const run = Effect.gen(function* () { return (yield* client.getHealth).status; });`,
        `const run = Effect.gen(function* () { return (yield* Fiber.join(fiber)).value; });`,
      ],
      invalid: [
        {
          code: `const run = Effect.gen(function* () { return yield* (yield* Store).get; });`,
          errors: 1,
        },
        {
          code: `const run = Effect.gen(function* () { yield* (yield* Store).prune(now); });`,
          errors: 1,
        },
        {
          code: `const run = Effect.gen(function* () { const { status } = yield* (yield* Recorder).getCaptureStatus; return status; });`,
          errors: 1,
        },
      ],
    });
  });
});
