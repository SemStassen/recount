import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vite-plus/test";

import { importOwnershipViolation } from "../rules/import-ownership.ts";

describe("import ownership", () => {
  test("checks imports, re-exports, and dynamic imports through the lint plugin", () => {
    const directory = mkdtempSync(
      path.join(tmpdir(), "recount-import-ownership-")
    );

    try {
      const sourceDirectory = path.join(
        directory,
        "packages/domain/src/project"
      );

      mkdirSync(sourceDirectory, { recursive: true });
      writeFileSync(path.join(directory, "package.json"), '{"type":"module"}');
      writeFileSync(
        path.join(directory, "vite.config.mjs"),
        `export default ${JSON.stringify({
          lint: {
            categories: { correctness: "off" },
            jsPlugins: [
              {
                name: "recount",
                specifier: fileURLToPath(
                  new URL("../index.ts", import.meta.url)
                ),
              },
            ],
            rules: { "recount/import-ownership": "error" },
          },
        })}`
      );
      writeFileSync(
        path.join(sourceDirectory, "project.ts"),
        `
        import { Database } from "@recount/db";
        export * from "../client/client.ts";
        const application = import("../../../../apps/api/src/worker.ts");
        type NativeBinding = import("electron").BrowserWindow;
      `
      );

      const result = spawnSync(
        "vp",
        ["lint", sourceDirectory, "--format", "json"],
        {
          cwd: directory,
          encoding: "utf-8",
        }
      );

      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(result.stdout.match(/recount\(import-ownership\)/gu)).toHaveLength(
        4
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 20_000);

  test.each([
    ["packages/domain/src/project/project.ts", "@recount/kernel"],
    ["packages/domain/src/project/project.ts", "effect/Schema"],
    ["packages/domain/src/project/project.ts", "@recount/event-sourcing"],
    ["packages/event-sourcing/src/postgres.ts", "effect/sql"],
    ["packages/event-sourcing/src/postgres.ts", "./event-store.ts"],
    [
      "packages/event-sourcing/tests/pg-event-store.test.ts",
      "@effect/sql-pglite",
    ],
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
    ["apps/api/src/worker.ts", "../../notifications/deployment.ts"],
  ])("allows %s to import %s", (filename, specifier) => {
    expect(
      importOwnershipViolation(`/repo/${filename}`, specifier)
    ).toBeUndefined();
  });

  test.each([
    ["packages/domain/src/project/project.ts", "@recount/db"],
    ["packages/event-sourcing/src/postgres.ts", "@recount/kernel"],
    ["packages/event-sourcing/src/postgres.ts", "@effect/sql-pg"],
    ["packages/event-sourcing/src/postgres.ts", "drizzle-orm"],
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
  ])("rejects %s importing %s", (filename, specifier) => {
    expect(
      importOwnershipViolation(`/repo/${filename}`, specifier)
    ).toBeDefined();
  });
});
