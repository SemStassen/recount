import { describe } from "@effect/vitest";

import { noDoWhileRule } from "../rules/no-do-while.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-do-while", () => {
  ruleTester.run("rejects do-while loops", noDoWhileRule, {
    valid: [`while (queue.length > 0) { queue.pop(); }`],
    invalid: [
      { code: `do { page += 1; } while (page <= pageCount);`, errors: 1 },
    ],
  });
});
