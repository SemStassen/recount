import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("layer-naming", () => {
  test("requires a camelCase name with a Layer suffix on variables built from Layer", () => {
    const reports = reportsPerCase("layer-naming", {
      allowed: [
        `const recorderLayer = Layer.effect(Recorder, make);`,
        `const dependenciesLayer = Layer.mergeAll(aLayer, bLayer);`,
        `const testLayer = Layer.succeed(Clock, clock).pipe(Layer.provide(baseLayer));`,
        `const clientContext = yield* Layer.build(clientLayer);`,
        `const program = Effect.succeed(1).pipe(Effect.provide(testLayer));`,
        `const memoMap = Layer.makeMemoMapUnsafe();`,
      ],
      rejected: [
        `const spawner = Layer.unwrap(makeSpawner);`,
        `const dependencies = Layer.mergeAll(aLayer, bLayer);`,
        `const failingRepository = Layer.effect(Repository, make);`,
        `const deploymentProviders = Layer.mergeAll(a, b).pipe(Layer.provide(c));`,
        `const RecorderLayer = Layer.effect(Recorder, make);`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1]);
  });
});
