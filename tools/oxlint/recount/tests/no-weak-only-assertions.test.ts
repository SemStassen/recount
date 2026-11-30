import { describe } from "@effect/vitest";

import { noWeakOnlyAssertionsRule } from "../rules/no-weak-only-assertions.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-weak-only-assertions", () => {
  ruleTester.run(
    "rejects tests whose only assertions check existence or non-throwing",
    noWeakOnlyAssertionsRule,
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
          errors: 1,
        },
        {
          code: `it.effect("only checks truthy identifier", () => Effect.sync(() => { expect(result).toBeTruthy(); }));`,
          errors: 1,
        },
        {
          code: `test("only checks does not throw", () => { expect(() => runTask()).not.toThrow(); });`,
          errors: 1,
        },
        {
          code: `it("only checks typeof", () => { expect(typeof handler).toBe("function"); });`,
          errors: 1,
        },
        {
          code: `it("only checks property presence", () => { expect(row).toHaveProperty("id"); });`,
          errors: 1,
        },
      ],
    }
  );
});
