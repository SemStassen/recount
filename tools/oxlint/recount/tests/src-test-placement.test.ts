import { describe } from "@effect/vitest";

import { srcTestPlacementRule } from "../rules/src-test-placement.ts";
import { ruleTester } from "./rule-tester.ts";

describe("src-test-placement", () => {
  ruleTester.run(
    "allows single-file tests in src/ and rejects multi-file or unmatched tests",
    srcTestPlacementRule,
    {
      valid: [
        {
          code: `import { describe } from "@effect/vitest"; import { Spend } from "./spend.ts";`,
          filename: "packages/domain/src/spend/spend.test.ts",
        },
        {
          code: `import { makeClientFixture } from "@recount/domain/fixtures/client"; import { formatTime } from "#utils/time-text.ts";`,
          filename: "packages/app-ui/src/utils/time-text.test.ts",
        },
        {
          code: `import { makeProjectFixture } from "../../fixtures/project.ts"; import { Spend } from "./spend.ts";`,
          filename: "packages/domain/src/spend/spend.test.ts",
        },
        {
          code: `import { formatCsv } from "../../src/features/reports/format-time-entries-csv.ts"; import { makeReportCatalog } from "../../src/features/reports/report-catalog.ts";`,
          filename:
            "packages/app-ui/tests/reports/format-time-entries-csv.test.ts",
        },
      ],
      invalid: [
        {
          code: `import { workspaceCommandsByTag } from "./workspace-command.ts";`,
          errors: [{ messageId: "extraSrcImport" }],
          filename: "packages/domain/src/command/access.test.ts",
        },
        {
          code: `import { formatCsv } from "./format-time-entries-csv.ts"; import { makeReportCatalog } from "./report-catalog.ts";`,
          errors: [{ messageId: "extraSrcImport" }],
          filename:
            "packages/app-ui/src/features/reports/format-time-entries-csv.test.ts",
        },
        {
          code: `import { ScreenpipeClient } from "./client.ts"; import { acquireHealth } from "./health-observation.ts";`,
          errors: [{ messageId: "extraSrcImport" }],
          filename:
            "apps/desktop/src/main/recorder/screenpipe/health-observation.test.ts",
        },
        {
          code: `import { describe, expect, it } from "@effect/vitest";`,
          errors: [{ messageId: "missingSubject" }],
          filename: "packages/domain/src/spend/spend.test.ts",
        },
      ],
    }
  );
});
