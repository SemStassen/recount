import { describe } from "@effect/vitest";

import { noModuleLevelMutableStateRule } from "../rules/no-module-level-mutable-state.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-module-level-mutable-state", () => {
  describe("rejects module-level let and var", () => {
    ruleTester.run(
      "no-module-level-mutable-state",
      noModuleLevelMutableStateRule,
      {
        valid: [
          `const limit = 10;`,
          `function count() { let total = 0; total += 1; return total; }`,
        ],
        invalid: [
          { code: `let cache = new Map();`, errors: 1 },
          { code: `export var count = 0;`, errors: 1 },
        ],
      }
    );
  });
});
