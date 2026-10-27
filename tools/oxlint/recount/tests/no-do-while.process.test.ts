import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-do-while", () => {
  test("rejects do-while loops", () => {
    const reports = reportsPerCase("no-do-while", {
      allowed: [`while (queue.length > 0) { queue.pop(); }`],
      rejected: [`do { page += 1; } while (page <= pageCount);`],
    });

    expect(reports.allowed).toStrictEqual([0]);
    expect(reports.rejected).toStrictEqual([1]);
  });
});
