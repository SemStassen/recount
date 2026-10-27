import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("service-static-layer", () => {
  test("rejects a service's layer declared beside its class", () => {
    const reports = reportsPerCase("service-static-layer", {
      allowed: [
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {\n  static readonly layer = Layer.effect(Store, make);\n}`,
        `import { Store } from "./store.ts";\nexport const storePgLayer = Layer.effect(Store, make);`,
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nconst clockLayer = Layer.succeed(Clock, clock);`,
      ],
      rejected: [
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nexport const storeLayer = Layer.effect(Store, make);`,
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nconst storeLayer = Layer.succeed(Store, store).pipe(Layer.provide(baseLayer));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
