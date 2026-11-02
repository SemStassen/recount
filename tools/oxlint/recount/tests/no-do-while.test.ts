import { describe } from "@effect/vitest";

import { noDoWhileRule } from "../rules/no-do-while.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-do-while", () => {
  describe("rejects do-while loops", () => {
    ruleTester.run("no-do-while", noDoWhileRule, {
      valid: [`while (queue.length > 0) { queue.pop(); }`],
      invalid: [
        { code: `do { page += 1; } while (page <= pageCount);`, errors: 1 },
      ],
    });
  });
});
