import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("directive-reason", () => {
  test("requires a reason on a disable directive", () => {
    const reports = reportsPerCase("directive-reason", {
      allowed: [
        `// oxlint-disable-next-line no-console -- The CLI prints its report.\nconsole.log(1);`,
        `/* oxlint-disable no-console -- The CLI prints its report. */\nconsole.log(1);`,
        `// A comment that mentions oxlint-disable in prose.\nconst value = 1;`,
      ],
      rejected: [
        `// oxlint-disable-next-line no-console\nconsole.log(1);`,
        `/* oxlint-disable no-console */\nconsole.log(1);`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
