import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-hand-plural", () => {
  test("rejects singular and plural text picked by comparing a count with 1", () => {
    const reports = reportsPerCase("no-hand-plural", {
      allowed: [
        `const width = count === 1 ? 100 : 200;`,
        `const state = speed === 1 ? "success" : "warning";`,
        `const label = plural(count, { one: "day", other: \`\${count} days\` });`,
        `const label = count === 1 ? "Import" : "Imported";`,
      ],
      rejected: [
        `const label = count === 1 ? "day" : \`\${count} days\`;`,
        `const noun = 1 !== count ? "projects" : "project";`,
        `const label = count === 1 ? "1 entry" : \`\${count} entries\`;`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1]);
  });
});
