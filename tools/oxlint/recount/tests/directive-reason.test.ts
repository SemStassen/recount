import { describe } from "@effect/vitest";

import { directiveReasonRule } from "../rules/directive-reason.ts";
import { ruleTester } from "./rule-tester.ts";

describe("directive-reason", () => {
  ruleTester.run(
    "requires a one-line disable directive with a reason",
    directiveReasonRule,
    {
      valid: [
        `// oxlint-disable-next-line no-console -- The CLI prints its report.\nconsole.log(1);`,
        `console.log(1); // oxlint-disable-line no-console -- The CLI prints its report.`,
        `// A comment that mentions oxlint-disable in prose.\nconst value = 1;`,
      ],
      invalid: [
        {
          code: `// oxlint-disable-next-line no-console\nconsole.log(1);`,
          errors: 1,
        },
        {
          code: `/* oxlint-disable no-console -- The CLI prints its report. */\nconsole.log(1);`,
          errors: [{ messageId: "oneLine" }],
        },
        {
          code: `/* oxlint-disable no-console -- Not an oxlint-disable-next-line. */\nconsole.log(1);`,
          errors: [{ messageId: "oneLine" }],
        },
      ],
    }
  );
});
