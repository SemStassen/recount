import { describe } from "@effect/vitest";

import { noManualEffectRuntimeInTestsRule } from "../rules/no-manual-effect-runtime-in-tests.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-manual-effect-runtime-in-tests", () => {
  describe("rejects running an Effect by hand", () => {
    ruleTester.run(
      "no-manual-effect-runtime-in-tests",
      noManualEffectRuntimeInTestsRule,
      {
        valid: [`it.effect("works", () => Effect.succeed(1));`],
        invalid: [
          {
            code: `test("works", async () => { await Effect.runPromise(program); });`,
            errors: 1,
          },
          {
            code: `test("works", () => { Effect.runSync(program); });`,
            errors: 1,
          },
        ],
      }
    );
  });
});
