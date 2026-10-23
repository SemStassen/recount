import { describe, expect, test } from "vite-plus/test";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-dynamic-import", () => {
  test("rejects import() expressions", () => {
    const reports = reportsPerCase("no-dynamic-import", {
      allowed: [
        `import { something } from "./module";`,
        `type Module = typeof import("./module");`,
      ],
      rejected: [
        `const module = await import("./module");`,
        `await import(/* @vite-ignore */ entry.href);`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
