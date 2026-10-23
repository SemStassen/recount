import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("layer-naming", () => {
  test("requires a Layer suffix on variables built from Layer", () => {
    const reports = reportsPerCase("layer-naming", {
      allowed: [
        `const RecorderLayer = Layer.effect(Recorder, make);`,
        `const DependenciesLayer = Layer.mergeAll(ALayer, BLayer);`,
        `const TestLayer = Layer.succeed(Clock, clock).pipe(Layer.provide(BaseLayer));`,
        `const clientContext = yield* Layer.build(ClientLayer);`,
        `const program = Effect.succeed(1).pipe(Effect.provide(TestLayer));`,
        `const memoMap = Layer.makeMemoMapUnsafe();`,
      ],
      rejected: [
        `const spawner = Layer.unwrap(makeSpawner);`,
        `const dependencies = Layer.mergeAll(ALayer, BLayer);`,
        `const failingRepository = Layer.effect(Repository, make);`,
        `const deploymentProviders = Layer.mergeAll(a, b).pipe(Layer.provide(c));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1]);
  });
});
