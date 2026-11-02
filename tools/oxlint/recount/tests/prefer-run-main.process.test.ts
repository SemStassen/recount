import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("prefer-run-main", () => {
  test("runs a module's program with runMain", () => {
    const reports = reportsPerCase("prefer-run-main", {
      allowed: [
        `BunRuntime.runMain(program);`,
        `async function load() { await Effect.runPromise(program); }`,
        `const value = await Effect.runPromise(read);`,
      ],
      rejected: [
        `await Effect.runPromise(program);`,
        `Effect.runPromise(program);`,
        `await Effect.runPromiseExit(program);`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1]);
  });
});
