import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("service-shape-interface", () => {
  test("rejects service shapes written inline", () => {
    const reports = reportsPerCase("service-shape-interface", {
      allowed: [
        `interface StoreShape { readonly get: Effect.Effect<number>; }\nexport class Store extends Context.Service<Store, StoreShape>()("Store") {}`,
        `export class PgPool extends Context.Service<PgPool, Pool>()("PgPool") {}`,
      ],
      rejected: [
        `export class Store extends Context.Service<Store, { readonly get: Effect.Effect<number> }>()("Store") {}`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1]);
  });
});
