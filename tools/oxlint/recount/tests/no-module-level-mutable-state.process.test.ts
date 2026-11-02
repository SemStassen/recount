import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-module-level-mutable-state", () => {
  test("rejects module-level let and var", () => {
    const reports = reportsPerCase("no-module-level-mutable-state", {
      allowed: [
        `const limit = 10;`,
        `function count() { let total = 0; total += 1; return total; }`,
      ],
      rejected: [`let cache = new Map();`, `export var count = 0;`],
    });

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
