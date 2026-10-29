import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-inline-service-yield", () => {
  test("rejects members read straight off a yielded service", () => {
    const reports = reportsPerCase("no-inline-service-yield", {
      allowed: [
        `const run = Effect.gen(function* () { const store = yield* Store; return yield* store.get; });`,
        `const run = Effect.gen(function* () { return (yield* client.getHealth).status; });`,
        `const run = Effect.gen(function* () { return (yield* Fiber.join(fiber)).value; });`,
      ],
      rejected: [
        `const run = Effect.gen(function* () { return yield* (yield* Store).get; });`,
        `const run = Effect.gen(function* () { yield* (yield* Store).prune(now); });`,
        `const run = Effect.gen(function* () { const { status } = yield* (yield* Recorder).getCaptureStatus; return status; });`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1]);
  });
});
