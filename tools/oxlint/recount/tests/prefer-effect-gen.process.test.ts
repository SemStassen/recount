import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("prefer-effect-gen", () => {
  test("rejects pipes that chain more than one inline success step", () => {
    const reports = reportsPerCase("prefer-effect-gen", {
      allowed: [
        `find(id).pipe(Effect.orDie, Effect.withSpan("find"));`,
        `find(id).pipe(Effect.orDie, Effect.flatMap(Effect.fromOption(() => new NotFound())));`,
        `find(id).pipe(Effect.map((row) => row.name), Effect.orDie);`,
        `send().pipe(Effect.tapError((e) => log(e)), Effect.mapError(() => new Failed()));`,
        `send().pipe(Effect.tapCause((c) => log(c)), Effect.tap((r) => log(r)));`,
        `events.pipe(Stream.map((e) => e.id), Stream.filter((id) => id > 0));`,
      ],
      rejected: [
        `find(id).pipe(Effect.map((row) => row.name), Effect.flatMap((name) => save(name)));`,
        `find(id).pipe(Effect.orDie, Effect.tap((row) => log(row)), Effect.andThen(function () { return done; }));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
