import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("service-layer-of", () => {
  test("rejects a service layer that returns anything but Service.of", () => {
    const reports = reportsPerCase("service-layer-of", {
      allowed: [
        `Layer.effect(Store, Effect.gen(function* () {\n  return Store.of({ get: (id) => read(id) });\n}));`,
        `Layer.effect(Store, Effect.gen(function* () {\n  const read = (id) => Effect.gen(function* () { return { id }; });\n  return Store.of({ get: read });\n}).pipe(Effect.orDie));`,
        `Layer.effect(Store, Store.make);`,
      ],
      rejected: [
        `Layer.effect(Store, Effect.gen(function* () {\n  return { get: (id) => read(id) };\n}));`,
        `Layer.effect(Store, Effect.gen(function* () {\n  return { get } satisfies StoreShape;\n}).pipe(Effect.orDie));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
