import { describe } from "@effect/vitest";

import { effectDieRequiresErrorRule } from "../rules/effect-die-requires-error.ts";
import { ruleTester } from "./rule-tester.ts";

describe("effect-die-requires-error", () => {
  describe("rejects defects that can never be an Error", () => {
    ruleTester.run("effect-die-requires-error", effectDieRequiresErrorRule, {
      valid: [
        `Effect.die(new Error("broken"));`,
        `Effect.die(new TypeError("broken"));`,
        `Effect.die(new Error("write failed", { cause }));`,
        `Effect.die(defect);`,
        `Effect.die(makeError());`,
        `Effect.fail("recoverable");`,
      ],
      invalid: [
        { code: `Effect.die("broken");`, errors: 1 },
        { code: `Effect.die(\`broken \${id}\`);`, errors: 1 },
        { code: `Effect.die(42);`, errors: 1 },
        { code: `Effect.die(true);`, errors: 1 },
        { code: `Effect.die(null);`, errors: 1 },
        { code: `Effect.die(undefined);`, errors: 1 },
        { code: `Effect.die({ message: "broken" });`, errors: 1 },
        { code: `Effect.die([]);`, errors: 1 },
        { code: `Effect.die();`, errors: 1 },
      ],
    });
  });
});
