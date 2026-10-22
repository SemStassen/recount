import { describe, expect, test } from "vite-plus/test";

import { lintWithRule } from "./lint-fixture.ts";

describe("no-dynamic-import", () => {
  test("rejects import() expressions", () => {
    expect(
      lintWithRule("no-dynamic-import", {
        valid: `
        import { something } from "./module";
        type Module = typeof import("./module");
      `,
        invalid: `
        const module = await import("./module");
        await import(/* @vite-ignore */ entry.href);
      `,
      })
    ).toStrictEqual({ valid: 0, invalid: 2 });
  }, 20_000);
});
