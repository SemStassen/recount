import { describe } from "@effect/vitest";

import { serviceShapeInterfaceRule } from "../rules/service-shape-interface.ts";
import { ruleTester } from "./rule-tester.ts";

describe("service-shape-interface", () => {
  describe("rejects service shapes written inline", () => {
    ruleTester.run("service-shape-interface", serviceShapeInterfaceRule, {
      valid: [
        `interface StoreShape { readonly get: Effect.Effect<number>; }\nexport class Store extends Context.Service<Store, StoreShape>()("Store") {}`,
        `export class PgPool extends Context.Service<PgPool, Pool>()("PgPool") {}`,
      ],
      invalid: [
        {
          code: `export class Store extends Context.Service<Store, { readonly get: Effect.Effect<number> }>()("Store") {}`,
          errors: 1,
        },
      ],
    });
  });
});
