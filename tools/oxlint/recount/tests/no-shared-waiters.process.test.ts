import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-shared-waiters", () => {
  test("rejects coordination state built outside its owner", () => {
    const reports = reportsPerCase("no-shared-waiters", {
      allowed: [
        `function* layer() { const lane = yield* Semaphore.make(1); }`,
        `function* layer() { const lanes = yield* RcMap.make({ lookup: () => Semaphore.make(1) }); }`,
        `const start = DateTime.makeUnsafe("2026-10-01T09:00:00Z");`,
      ],
      rejected: [
        `const lane = Semaphore.makeUnsafe(1);`,
        `function laneFor() { return Semaphore.makeUnsafe(1); }`,
        `const done = Deferred.makeUnsafe();`,
        `const gate = Latch.makeUnsafe();`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1]);
  });
});
