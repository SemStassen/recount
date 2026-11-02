import { describe } from "@effect/vitest";

import { effectRequiresConcurrencyRule } from "../rules/effect-requires-concurrency.ts";
import { ruleTester } from "./rule-tester.ts";

describe("effect-requires-concurrency", () => {
  describe("requires a literal concurrency option", () => {
    ruleTester.run(
      "effect-requires-concurrency",
      effectRequiresConcurrencyRule,
      {
        valid: [
          `Effect.all(effects, { concurrency: 10 });`,
          `Effect.all(effects, { discard: true, concurrency: "unbounded" });`,
          `Effect.all(effects, { concurrency: getConcurrency() });`,
          `Other.all(effects);`,
          `Effect.forEach(items, f, { concurrency: 1 });`,
          `Effect.forEach(f, { concurrency: "unbounded", discard: true });`,
        ],
        invalid: [
          {
            code: `Effect.all([Effect.succeed({ concurrency: 10 })]);`,
            errors: 1,
          },
          { code: `Effect.all(effects);`, errors: 1 },
          { code: `Effect.all(effects, {});`, errors: 1 },
          { code: `Effect.all(effects, { discard: true });`, errors: 1 },
          { code: `Effect.all(effects, options);`, errors: 1 },
          { code: `Effect.all(effects, { ...options });`, errors: 1 },
          { code: `Effect.forEach(items, f);`, errors: 1 },
          { code: `Effect.forEach(items, f, { discard: true });`, errors: 1 },
          { code: `Effect.forEach(f);`, errors: 1 },
          { code: `Effect.validate(items, f);`, errors: 1 },
        ],
      }
    );
  });
});
