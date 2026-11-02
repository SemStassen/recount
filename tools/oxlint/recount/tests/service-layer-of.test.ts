import { describe } from "@effect/vitest";

import { serviceLayerOfRule } from "../rules/service-layer-of.ts";
import { ruleTester } from "./rule-tester.ts";

describe("service-layer-of", () => {
  describe("rejects a service layer that returns anything but Service.of", () => {
    ruleTester.run("service-layer-of", serviceLayerOfRule, {
      valid: [
        `Layer.effect(Store, Effect.gen(function* () {\n  return Store.of({ get: (id) => read(id) });\n}));`,
        `Layer.effect(Store, Effect.gen(function* () {\n  const read = (id) => Effect.gen(function* () { return { id }; });\n  return Store.of({ get: read });\n}).pipe(Effect.orDie));`,
        `Layer.effect(Store, Store.make);`,
      ],
      invalid: [
        {
          code: `Layer.effect(Store, Effect.gen(function* () {\n  return { get: (id) => read(id) };\n}));`,
          errors: 1,
        },
        {
          code: `Layer.effect(Store, Effect.gen(function* () {\n  return { get } satisfies StoreShape;\n}).pipe(Effect.orDie));`,
          errors: 1,
        },
      ],
    });
  });
});
