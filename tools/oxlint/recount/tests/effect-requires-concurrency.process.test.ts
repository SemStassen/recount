import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("effect-requires-concurrency", () => {
  test("requires a literal concurrency option", () => {
    const reports = reportsPerCase("effect-requires-concurrency", {
      allowed: [
        `Effect.all(effects, { concurrency: 10 });`,
        `Effect.all(effects, { discard: true, concurrency: "unbounded" });`,
        `Effect.all(effects, { concurrency: getConcurrency() });`,
        `Other.all(effects);`,
        `Effect.forEach(items, f, { concurrency: 1 });`,
        `Effect.forEach(f, { concurrency: "unbounded", discard: true });`,
      ],
      rejected: [
        `Effect.all([Effect.succeed({ concurrency: 10 })]);`,
        `Effect.all(effects);`,
        `Effect.all(effects, {});`,
        `Effect.all(effects, { discard: true });`,
        `Effect.all(effects, options);`,
        `Effect.all(effects, { ...options });`,
        `Effect.forEach(items, f);`,
        `Effect.forEach(items, f, { discard: true });`,
        `Effect.forEach(f);`,
        `Effect.validate(items, f);`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });
});
