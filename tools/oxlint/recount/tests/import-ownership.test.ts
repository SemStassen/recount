import { describe, expect, test } from "@effect/vitest";

import {
  importOwnershipViolation,
  importOwnershipRule,
} from "../rules/import-ownership.ts";
import { ruleTester } from "./rule-tester.ts";

describe("import ownership", () => {
  ruleTester.run(
    "checks imports, re-exports, and dynamic imports through the lint plugin",
    importOwnershipRule,
    {
      valid: [],
      invalid: [
        {
          code: `import { Database } from "@recount/db";`,
          errors: 1,
          filename: "packages/domain/src/project/project.ts",
        },
        {
          code: `export * from "../client/client.ts";`,
          errors: 1,
          filename: "packages/domain/src/project/project.ts",
        },
        {
          code: `const application = import("../../../../apps/api/src/worker.ts");`,
          errors: 1,
          filename: "packages/domain/src/project/project.ts",
        },
        {
          code: `type NativeBinding = import("electron").BrowserWindow;`,
          errors: 1,
          filename: "packages/domain/src/project/project.ts",
        },
      ],
    }
  );

  test.each([
    ["packages/domain/src/project/project.ts", "@recount/kernel"],
    ["packages/domain/src/project/project.ts", "effect/sql"],
    ["packages/domain/src/project/project-operations.ts", "#client"],
    [
      "packages/runtime-server/src/capabilities/project/project-queries.ts",
      "#shared/sql-errors.ts",
    ],
    [
      "packages/runtime-server/src/capabilities/project/project-queries.ts",
      "#capabilities/client",
    ],
    [
      "packages/runtime-server/src/execution/workspace-execution-layer.ts",
      "#capabilities/project/adapters",
    ],
    [
      "packages/runtime-server/src/capabilities/connector/toggl/toggl-connector.ts",
      "../connector.ts",
    ],
    [
      "packages/runtime-server/tests/project.test.ts",
      "../../src/capabilities/project/project-queries.ts",
    ],
    ["packages/app-ui/src/runtime/auth-client.ts", "better-auth/react"],
    ["packages/app-ui/src/host/app-host.tsx", "./recorded-activity.ts"],
    [
      "packages/runtime-server/tests/project.test.ts",
      "@recount/db/tests/harness/pglite",
    ],
    ["packages/domain/src/project/project.test.ts", "@effect/vitest"],
    ["apps/api/src/worker.ts", "../../notifications/deployment.ts"],
    ["apps/api/src/worker.ts", "@recount/deployment/database"],
    ["packages/deployment/src/planetscale-database.ts", "@recount/db"],
    ["packages/deployment/src/database.ts", "./local-database.ts"],
    ["packages/domain/src/sync/sync-command.ts", "#project"],
    ["packages/protocol/src/rpc/v1/sync.ts", "@recount/domain/sync"],
    [
      "packages/domain/tests/budget/project-burn.test.ts",
      "../../fixtures/time-entry.ts",
    ],
    [
      "packages/app-ui/tests/calendar/interaction/interaction-state.test.tsx",
      "@recount/domain/fixtures/time-entry",
    ],
    [
      "packages/runtime-server/seed/project.ts",
      "@recount/domain/fixtures/project",
    ],
    ["packages/domain/fixtures/project.ts", "#project"],
    [
      "packages/deployment/src/preview-seed.ts",
      "@recount/runtime-server/seed/project",
    ],
  ])("allows %s to import %s", (filename, specifier) => {
    expect(
      importOwnershipViolation(`/repo/${filename}`, specifier)
    ).toBeUndefined();
  });

  test.each([
    ["packages/domain/src/project/project.ts", "@recount/db"],
    ["packages/domain/src/project/project.test.ts", "@recount/db"],
    ["packages/domain/src/project/project.ts", "@recount/api"],
    ["packages/domain/src/project/project.ts", "../../../db/src/database.ts"],
    ["packages/domain/src/project/project.ts", "react"],
    ["packages/domain/src/project/project.ts", "@alchemy.run/cloudflare"],
    ["packages/domain/src/project/project.ts", "../client/client.ts"],
    ["packages/domain/src/project/project.ts", "#client/client.ts"],
    [
      "packages/domain/src/project/project.ts",
      "@recount/domain/client/client.ts",
    ],
    [
      "packages/runtime-server/src/capabilities/project/project-queries.ts",
      "../client/client-queries.ts",
    ],
    [
      "packages/runtime-server/src/capabilities/project/project-queries.ts",
      "#capabilities/client/client-queries.ts",
    ],
    [
      "packages/runtime-server/src/auth/better-auth.ts",
      "../../../../apps/api/src/composition.ts",
    ],
    ["packages/app-ui/src/main.tsx", "@recount/runtime-server/auth"],
    [
      "packages/app-ui/src/main.tsx",
      "../../runtime-server/src/auth/better-auth.ts",
    ],
    ["packages/app-ui/src/main.tsx", "electron"],
    ["packages/app-ui/src/main.tsx", "node:fs"],
    ["packages/app-ui/src/main.tsx", "@recount/db/tests/harness/pglite"],
    [
      "packages/runtime-server/src/auth/better-auth.ts",
      "../../tests/fixtures/workspace.ts",
    ],
    ["packages/db/drizzle-dev.config.ts", "@recount/deployment/local-database"],
    [
      "packages/runtime-server/seed/workspace.ts",
      "../../deployment/src/stage.ts",
    ],
    ["packages/domain/src/project/project-operations.ts", "#sync"],
    ["packages/domain/src/project/project-operations.ts", "../client/index.ts"],
    [
      "packages/runtime-server/src/execution/workspace-execution-layer.ts",
      "../capabilities/project/adapters.ts",
    ],
    ["packages/domain/src/billing/billing-operations.ts", "../sync/index.ts"],
    ["packages/protocol/src/rpc/v1/project.ts", "@recount/domain/project"],
    ["packages/app-ui/src/main.tsx", "@recount/domain/fixtures/time-entry"],
    ["packages/domain/src/project/project.ts", "../../fixtures/project.ts"],
    [
      "packages/deployment/src/database.ts",
      "@recount/runtime-server/seed/project",
    ],
    [
      "packages/runtime-server/src/capabilities/project/project-queries.ts",
      "../../../seed/project.ts",
    ],
  ])("rejects %s importing %s", (filename, specifier) => {
    expect(
      importOwnershipViolation(`/repo/${filename}`, specifier)
    ).toBeDefined();
  });
});
