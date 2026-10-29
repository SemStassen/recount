import { describe, expect, test } from "@effect/vitest";

import { importOwnershipViolation } from "../rules/import-ownership.ts";
import { reportsPerCase } from "./lint-fixture.ts";

describe("import ownership", () => {
  test("checks imports, re-exports, and dynamic imports through the lint plugin", () => {
    expect(
      reportsPerCase(
        "import-ownership",
        {
          rejected: [
            `import { Database } from "@recount/db";`,
            `export * from "../client/client.ts";`,
            `const application = import("../../../../apps/api/src/worker.ts");`,
            `type NativeBinding = import("electron").BrowserWindow;`,
          ],
        },
        "packages/domain/src/project/project.ts"
      ).rejected
    ).toStrictEqual([1, 1, 1, 1]);
  });

  test.each([
    ["packages/domain/src/project/project.ts", "@recount/kernel"],
    ["packages/domain/src/project/project.ts", "effect/sql"],
    ["packages/domain/src/project/project-operations.ts", "#client"],
    ["packages/domain/src/project/project-operations.ts", "../client/index.ts"],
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
      "../capabilities/project/adapters.ts",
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
    ["packages/domain/src/compositions/save-project-settings.ts", "#project"],
    ["packages/domain/src/sync/workspace-command.ts", "#compositions"],
    ["packages/protocol/src/rpc/v1/sync.ts", "@recount/domain/sync"],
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
    ["packages/domain/src/project/project.ts", "alchemy/Cloudflare"],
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
    ["packages/domain/src/project/project-operations.ts", "#compositions"],
    ["packages/domain/src/billing/billing-operations.ts", "../sync/index.ts"],
    [
      "packages/domain/src/compositions/save-project-settings.ts",
      "../sync/index.ts",
    ],
    ["packages/protocol/src/rpc/v1/project.ts", "@recount/domain/project"],
  ])("rejects %s importing %s", (filename, specifier) => {
    expect(
      importOwnershipViolation(`/repo/${filename}`, specifier)
    ).toBeDefined();
  });
});
