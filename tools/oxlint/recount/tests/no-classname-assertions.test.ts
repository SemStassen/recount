import { describe } from "@effect/vitest";

import { noClassnameAssertionsRule } from "../rules/no-classname-assertions.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-classname-assertions", () => {
  ruleTester.run(
    "rejects assertions on CSS class lists",
    noClassnameAssertionsRule,
    {
      valid: [
        `expect(button.getAttribute("aria-pressed")).toBe("true");`,
        `expect(document.documentElement).toHaveClass("dark");`,
        `expect(document.documentElement.classList.contains("dark")).toBe(true);`,
        `expect(item.dataset.state).toBe("open");`,
      ],
      invalid: [
        {
          code: `expect(button).toHaveClass("active");`,
          errors: 1,
        },
        {
          code: `expect(button.className).toContain("active");`,
          errors: 1,
        },
        {
          code: `expect(button.getAttribute("class")).toContain("active");`,
          errors: 1,
        },
        {
          code: `expect(button.classList.contains("active")).toBe(true);`,
          errors: 1,
        },
      ],
    }
  );
});
