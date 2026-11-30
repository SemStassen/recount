import { describe } from "@effect/vitest";

import { noSourceTextAssertionsRule } from "../rules/no-source-text-assertions.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-source-text-assertions", () => {
  ruleTester.run(
    "rejects reading repository source files in tests",
    noSourceTextAssertionsRule,
    {
      valid: [
        `const data = readFileSync(join(import.meta.dirname, "fixtures/sample.json"), "utf8");`,
        `const manifest = fs.readFileSync(join(root, "package.json"), "utf8");`,
        `const files = readdirSync(join(import.meta.dirname, "migrations"));`,
        `const body = service.readFile("notes.txt");`,
      ],
      invalid: [
        {
          code: `const src = readFileSync("src/index.ts", "utf8");`,
          errors: 1,
        },
        {
          code: `const root = new URL("..", import.meta.url); const src = fs.readFileSync(root, "utf8");`,
          errors: 1,
        },
        {
          code: `const files = execSync("git ls-files", { encoding: "utf8" });`,
          errors: 1,
        },
        {
          code: `const content = Bun.file("packages/ui/src/button.tsx");`,
          errors: 1,
        },
      ],
    }
  );
});
