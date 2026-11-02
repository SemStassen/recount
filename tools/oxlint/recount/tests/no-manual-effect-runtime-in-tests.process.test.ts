import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-manual-effect-runtime-in-tests", () => {
  test("rejects running an Effect by hand", () => {
    const reports = reportsPerCase("no-manual-effect-runtime-in-tests", {
      allowed: [`it.effect("works", () => Effect.succeed(1));`],
      rejected: [
        `test("works", async () => { await Effect.runPromise(program); });`,
        `test("works", () => { Effect.runSync(program); });`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
