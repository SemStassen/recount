import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("component-props-interface", () => {
  test("rejects inline component props types", () => {
    const reports = reportsPerCase(
      "component-props-interface",
      {
        allowed: [
          `interface ButtonProps { label: string }
export function Button({ label }: ButtonProps) { return <button>{label}</button>; }`,
          `function formatLabel({ label }: { label: string }) { return label; }`,
        ],
        rejected: [
          `export function Button({ label }: { label: string }) { return <button>{label}</button>; }`,
        ],
      },
      "case.tsx"
    );

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1]);
  });
});
