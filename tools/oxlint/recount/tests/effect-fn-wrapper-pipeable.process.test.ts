import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("effect-fn-wrapper-pipeable", () => {
  test("passes a wrapper of the whole body as a trailing argument", () => {
    const reports = reportsPerCase("effect-fn-wrapper-pipeable", {
      allowed: [
        `const update = Effect.fn("Clients.update")(function* () { return yield* repository.update(); }, transaction.run);`,
        `const create = Effect.fn("Workspaces.create")(function* () { yield* check; return yield* transaction.run(Effect.gen(function* () { return 1; })); });`,
        `const run = Effect.gen(function* () { return yield* transaction.run(Effect.gen(function* () { return 1; })); });`,
      ],
      rejected: [
        `const update = Effect.fn("Clients.update")(function* () { return yield* transaction.run(Effect.gen(function* () { return 1; })); });`,
        `const update = Effect.fnUntraced(function* () { return yield* transaction.run(Effect.gen(function* () { return 1; })); });`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
