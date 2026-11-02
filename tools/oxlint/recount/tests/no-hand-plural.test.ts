import { describe } from "@effect/vitest";

import { noHandPluralRule } from "../rules/no-hand-plural.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-hand-plural", () => {
  describe("rejects singular and plural text picked by comparing a count with 1", () => {
    ruleTester.run("no-hand-plural", noHandPluralRule, {
      valid: [
        `const width = count === 1 ? 100 : 200;`,
        `const state = speed === 1 ? "success" : "warning";`,
        `const label = plural(count, { one: "day", other: \`\${count} days\` });`,
        `const label = count === 1 ? "Import" : "Imported";`,
      ],
      invalid: [
        {
          code: `const label = count === 1 ? "day" : \`\${count} days\`;`,
          errors: 1,
        },
        {
          code: `const noun = 1 !== count ? "projects" : "project";`,
          errors: 1,
        },
        {
          code: `const label = count === 1 ? "1 entry" : \`\${count} entries\`;`,
          errors: 1,
        },
      ],
    });
  });
});
