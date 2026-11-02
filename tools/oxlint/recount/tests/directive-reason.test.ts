import { describe } from "@effect/vitest";

import { directiveReasonRule } from "../rules/directive-reason.ts";
import { ruleTester } from "./rule-tester.ts";

describe("directive-reason", () => {
  describe("requires a reason on a disable directive", () => {
    ruleTester.run("directive-reason", directiveReasonRule, {
      valid: [
        `// oxlint-disable-next-line no-console -- The CLI prints its report.\nconsole.log(1);`,
        `/* oxlint-disable no-console -- The CLI prints its report. */\nconsole.log(1);`,
        `// A comment that mentions oxlint-disable in prose.\nconst value = 1;`,
      ],
      invalid: [
        {
          code: `// oxlint-disable-next-line no-console\nconsole.log(1);`,
          errors: 1,
        },
        { code: `/* oxlint-disable no-console */\nconsole.log(1);`, errors: 1 },
      ],
    });
  });
});
