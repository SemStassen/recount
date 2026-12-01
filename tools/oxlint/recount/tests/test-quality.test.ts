import { describe } from "@effect/vitest";

import { testQualityRule } from "../rules/test-quality.ts";
import { ruleTester } from "./rule-tester.ts";

describe("test-quality", () => {
  ruleTester.run(
    "rejects tests whose only assertions check existence or non-throwing",
    testQualityRule,
    {
      valid: [
        `it("checks concrete value", () => { expect(result).toStrictEqual({ id: 1 }); });`,
        `it.effect("pairs presence with value", () => Effect.sync(() => { expect(row).toBeDefined(); expect(row.name).toBe("Acme"); }));`,
        `it("validates decoder", () => { expect(() => decodeProject(raw)).not.toThrow(); });`,
        `it("checks throwing query", () => { expect(screen.getByRole("button")).toBeDefined(); });`,
        `it("delegates to helper", () => { expectProject(result); expect(result).toBeDefined(); });`,
        `it("checks computed boolean", () => { expect(isArchived(project)).toBeTruthy(); });`,
        `it("checks type error", () => {
          // @ts-expect-error invalid input
          expect(build(123)).toBeDefined();
        });`,
      ],
      invalid: [
        {
          code: `it("only checks defined", () => { expect(result).toBeDefined(); });`,
          errors: [{ messageId: "weakOnly" }],
        },
        {
          code: `it.effect("only checks truthy identifier", () => Effect.sync(() => { expect(result).toBeTruthy(); }));`,
          errors: [{ messageId: "weakOnly" }],
        },
        {
          code: `test("only checks does not throw", () => { expect(() => runTask()).not.toThrow(); });`,
          errors: [{ messageId: "weakOnly" }],
        },
        {
          code: `it("only checks typeof", () => { expect(typeof handler).toBe("function"); });`,
          errors: [{ messageId: "weakOnly" }],
        },
        {
          code: `it("only checks property presence", () => { expect(row).toHaveProperty("id"); });`,
          errors: [{ messageId: "weakOnly" }],
        },
      ],
    }
  );

  ruleTester.run(
    "rejects reading repository source files in tests",
    testQualityRule,
    {
      valid: [
        `const data = readFileSync(join(import.meta.dirname, "fixtures/sample.json"), "utf8");`,
        `const manifest = fs.readFileSync(join(root, "package.json"), "utf8");`,
        `const files = readdirSync(join(import.meta.dirname, "migrations"));`,
        `const body = service.readFile("notes.txt");`,
        `const entryPoints = Object.keys(import.meta.glob("../../domain/src/*/index.ts"));`,
      ],
      invalid: [
        {
          code: `const src = readFileSync("src/index.ts", "utf8");`,
          errors: [{ messageId: "sourceText" }],
        },
        {
          code: `const root = new URL("..", import.meta.url); const src = fs.readFileSync(root, "utf8");`,
          errors: [{ messageId: "sourceText" }],
        },
        {
          code: `const files = execSync("git ls-files", { encoding: "utf8" });`,
          errors: [{ messageId: "sourceText" }],
        },
        {
          code: `const content = Bun.file("packages/ui/src/button.tsx");`,
          errors: [{ messageId: "sourceText" }],
        },
        {
          code: `const files = import.meta.glob("../src/**/*.ts", { query: "?raw", eager: true });`,
          errors: [{ messageId: "sourceText" }],
        },
        {
          code: `const files = import.meta.glob("../src/**/*.ts?raw");`,
          errors: [{ messageId: "sourceText" }],
        },
      ],
    }
  );

  ruleTester.run("rejects assertions on CSS class lists", testQualityRule, {
    valid: [
      `expect(button.getAttribute("aria-pressed")).toBe("true");`,
      `expect(document.documentElement).toHaveClass("dark");`,
      `expect(document.documentElement.classList.contains("dark")).toBe(true);`,
      `expect(item.dataset.state).toBe("open");`,
    ],
    invalid: [
      {
        code: `expect(button).toHaveClass("active");`,
        errors: [{ messageId: "classname" }],
      },
      {
        code: `expect(button.className).toContain("active");`,
        errors: [{ messageId: "classname" }],
      },
      {
        code: `expect(button.getAttribute("class")).toContain("active");`,
        errors: [{ messageId: "classname" }],
      },
      {
        code: `expect(button.classList.contains("active")).toBe(true);`,
        errors: [{ messageId: "classname" }],
      },
    ],
  });
});
