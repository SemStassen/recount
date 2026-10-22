import { describe, expect, test } from "vite-plus/test";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-dynamic-import", () => {
  test("rejects import() expressions", () => {
    expect(
      reportsPerCase("no-dynamic-import", [
        `import { something } from "./module";`,
        `type Module = typeof import("./module");`,
      ])
    ).toStrictEqual([0, 0]);
    expect(
      reportsPerCase("no-dynamic-import", [
        `const module = await import("./module");`,
        `await import(/* @vite-ignore */ entry.href);`,
      ])
    ).toStrictEqual([1, 1]);
  }, 20_000);
});
