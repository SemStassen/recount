import { describe } from "@effect/vitest";

import { layerNamingRule } from "../rules/layer-naming.ts";
import { ruleTester } from "./rule-tester.ts";

describe("layer-naming", () => {
  describe("requires a camelCase name with a Layer suffix on variables built from Layer", () => {
    ruleTester.run("layer-naming", layerNamingRule, {
      valid: [
        `const recorderLayer = Layer.effect(Recorder, make);`,
        `const dependenciesLayer = Layer.mergeAll(aLayer, bLayer);`,
        `const testLayer = Layer.succeed(Clock, clock).pipe(Layer.provide(baseLayer));`,
        `function* build() { const clientContext = yield* Layer.build(clientLayer); }`,
        `const program = Effect.succeed(1).pipe(Effect.provide(testLayer));`,
        `const memoMap = Layer.makeMemoMapUnsafe();`,
      ],
      invalid: [
        { code: `const spawner = Layer.unwrap(makeSpawner);`, errors: 1 },
        {
          code: `const dependencies = Layer.mergeAll(aLayer, bLayer);`,
          errors: 1,
        },
        {
          code: `const failingRepository = Layer.effect(Repository, make);`,
          errors: 1,
        },
        {
          code: `const deploymentProviders = Layer.mergeAll(a, b).pipe(Layer.provide(c));`,
          errors: 1,
        },
        {
          code: `const RecorderLayer = Layer.effect(Recorder, make);`,
          errors: 1,
        },
      ],
    });
  });
});
