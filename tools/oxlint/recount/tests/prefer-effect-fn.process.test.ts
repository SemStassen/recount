import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("prefer-effect-fn", () => {
  test("rejects named functions that return Effect.gen", () => {
    const reports = reportsPerCase("prefer-effect-fn", {
      allowed: [
        `const archive = Effect.fn("Clients.archive")(function* (id) { yield* store.archive(id); });`,
        `const archive = Effect.fnUntraced(function* (id) { yield* store.archive(id); });`,
        `it.effect("archives", () => Effect.gen(function* () { yield* archive(id); }));`,
        `const program = Effect.gen(function* () { yield* archive(id); });`,
        `const archive = (id) => store.archive(id).pipe(Effect.orDie);`,
      ],
      rejected: [
        `const archive = (id) => Effect.gen(function* () { yield* store.archive(id); });`,
        `const archive = (id) => Effect.gen(function* () { yield* store.archive(id); }).pipe(Effect.orDie);`,
        `function archive(id) { return Effect.gen(function* () { yield* store.archive(id); }); }`,
        `const clients = { archive: (id) => Effect.gen(function* () { yield* store.archive(id); }) };`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1]);
  });
});
