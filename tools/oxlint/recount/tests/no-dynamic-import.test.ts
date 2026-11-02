import { describe } from "@effect/vitest";

import { noDynamicImportRule } from "../rules/no-dynamic-import.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-dynamic-import", () => {
  describe("rejects import() expressions", () => {
    ruleTester.run("no-dynamic-import", noDynamicImportRule, {
      valid: [
        `import { something } from "./module";`,
        `type Module = typeof import("./module");`,
      ],
      invalid: [
        { code: `const module = await import("./module");`, errors: 1 },
        { code: `await import(/* @vite-ignore */ entry.href);`, errors: 1 },
      ],
    });
  });
});
