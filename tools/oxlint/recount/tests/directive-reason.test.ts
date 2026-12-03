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
        `// @effect-diagnostics-next-line nodeBuiltinImport:off -- Tooling runs directly on Node.\nimport path from "node:path";`,
        `// A comment that mentions oxlint-disable and @effect-diagnostics in prose.\nconst value = 1;`,
      ],
      invalid: [
        {
          code: `// oxlint-disable-next-line no-console\nconsole.log(1);`,
          errors: [{ messageId: "reason" }],
        },
        {
          code: `/* oxlint-disable no-console -- The CLI prints its report. */\nconsole.log(1);`,
          errors: [{ messageId: "oneLine" }],
        },
        {
          code: `/* oxlint-disable no-console -- Not an oxlint-disable-next-line. */\nconsole.log(1);`,
          errors: [{ messageId: "oneLine" }],
        },
        {
          code: `// @effect-diagnostics-next-line nodeBuiltinImport:off\nimport path from "node:path";`,
          errors: [{ messageId: "effectReason" }],
        },
        {
          code: `// @effect-diagnostics nodeBuiltinImport:off -- Whole-file override.\nimport path from "node:path";`,
          errors: [{ messageId: "effectOneLine" }],
        },
      ],
    }
  );
});
