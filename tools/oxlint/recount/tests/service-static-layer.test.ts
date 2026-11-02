import { describe } from "@effect/vitest";

import { serviceStaticLayerRule } from "../rules/service-static-layer.ts";
import { ruleTester } from "./rule-tester.ts";

describe("service-static-layer", () => {
  describe("rejects a service's layer declared beside its class", () => {
    ruleTester.run("service-static-layer", serviceStaticLayerRule, {
      valid: [
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {\n  static readonly layer = Layer.effect(Store, make);\n}`,
        `import { Store } from "./store.ts";\nexport const storePgLayer = Layer.effect(Store, make);`,
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nconst clockLayer = Layer.succeed(Clock, clock);`,
      ],
      invalid: [
        {
          code: `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nexport const storeLayer = Layer.effect(Store, make);`,
          errors: 1,
        },
        {
          code: `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nconst storeLayer = Layer.succeed(Store, store).pipe(Layer.provide(baseLayer));`,
          errors: 1,
        },
      ],
    });
  });
});
