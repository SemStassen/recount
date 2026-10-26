import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("service-static-layer", () => {
  test("rejects a service's layer declared beside its class", () => {
    const reports = reportsPerCase("service-static-layer", {
      allowed: [
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {\n  static readonly layer = Layer.effect(Store, make);\n}`,
        `import { Store } from "./store.ts";\nexport const StorePgLayer = Layer.effect(Store, make);`,
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nconst ClockLayer = Layer.succeed(Clock, clock);`,
      ],
      rejected: [
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nexport const StoreLayer = Layer.effect(Store, make);`,
        `export class Store extends Context.Service<Store, StoreShape>()("Store") {}\nconst StoreLayer = Layer.succeed(Store, store).pipe(Layer.provide(BaseLayer));`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
