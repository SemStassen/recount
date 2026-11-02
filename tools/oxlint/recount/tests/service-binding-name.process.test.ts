import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("service-binding-name", () => {
  test("binds a yielded service to the camelCase of its name", () => {
    const reports = reportsPerCase("service-binding-name", {
      allowed: [
        `const run = Effect.gen(function* () { const mailer = yield* Mailer; });`,
        `const run = Effect.gen(function* () { const fileSystem = yield* FileSystem.FileSystem; });`,
        `const run = Effect.gen(function* () { const now = yield* DateTime.now; });`,
        `const run = Effect.gen(function* () { const isDev = yield* Alchemy.ALCHEMY_DEV; });`,
        `const run = Effect.gen(function* () { const stored = yield* store.get(id); });`,
      ],
      rejected: [
        `const run = Effect.gen(function* () { const mail = yield* Mailer; });`,
        `const run = Effect.gen(function* () { const fs = yield* FileSystem.FileSystem; });`,
        `const run = Effect.gen(function* () { const repository = yield* ClientRepository; });`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1]);
  });
});
