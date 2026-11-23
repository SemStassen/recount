import { existsSync, readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import {
  appUiRpcSeam,
  appUiSealedImport,
  appUiSealedSeamAllowlist,
  importOwnershipViolation,
  importOwnershipRule,
  workspaceImports,
} from "../rules/import-ownership.ts";
import { ruleTester } from "./rule-tester.ts";

const Dependencies = Schema.optional(
  Schema.Record(Schema.String, Schema.String)
);

const Manifest = Schema.fromJsonString(
  Schema.Struct({ dependencies: Dependencies, devDependencies: Dependencies })
);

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

  it.each([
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
      "../src/capabilities/project/project-queries.ts",
    ],
    ["packages/app-ui/src/runtime/auth-client.ts", "better-auth/react"],
    ["packages/app-ui/src/host/app-host.tsx", "./recorded-activity.ts"],
    [
      "packages/runtime-server/tests/project.test.ts",
      "@recount/db/tests/harness/pglite",
    ],
    ["packages/domain/src/project/project.test.ts", "@effect/vitest"],
    ["apps/api/src/worker.ts", "@recount/deployment/database"],
    ["apps/api/src/worker.ts", "./composition.ts"],
    ["packages/deployment/src/planetscale-database.ts", "@recount/db"],
    ["packages/deployment/src/database.ts", "./local-database.ts"],
    ["packages/domain/src/sync/sync-command.ts", "#project"],
    ["packages/protocol/src/rpc/sync.ts", "@recount/domain/sync"],
    ["packages/protocol/src/rpc/project.ts", "@recount/domain/project"],
    [
      "packages/app-ui/src/features/project/project-detail-page.tsx",
      "#features/spend/spends-table.tsx",
    ],
    [
      "packages/app-ui/src/features/time-entry/calendar/calendar-lane.tsx",
      "../calendar-state.ts",
    ],
    [
      "packages/app-ui/src/routes/_authenticated/route.tsx",
      "#features/time-entry/work-suggestions/use-requested-review-day.ts",
    ],
    ["packages/app-ui/src/atoms/project.ts", "./workspace-rpc.ts"],
    ["packages/app-ui/tests/atoms/rpc.test.ts", "../../src/atoms/rpc.ts"],
    ["packages/app-ui/src/utils/time-text.ts", "effect"],
    ["packages/app-ui/src/utils/time-text.test.ts", "#utils/time-text.ts"],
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
      "stacks/recount/preview-database/seed.ts",
      "@recount/runtime-server/seed/project",
    ],
  ])("allows %s to import %s", (filename, specifier) => {
    expect(
      importOwnershipViolation(`/repo/${filename}`, specifier)
    ).toBeUndefined();
  });

  it.each([
    ["packages/domain/src/project/project.ts", "@recount/db"],
    ["packages/domain/src/project/project.test.ts", "@recount/db"],
    ["packages/domain/src/project/project.ts", "@recount/deployment/stage"],
    ["packages/protocol/src/rpc/project.ts", "@recount/db"],
    ["packages/protocol/src/rpc/project.ts", "@recount/runtime-server/auth"],
    ["packages/ui/src/button.tsx", "@recount/domain/project"],
    ["packages/domain/src/project/project.ts", "@recount/api"],
    ["packages/domain/src/project/project.ts", "../../../db/src/database.ts"],
    ["packages/domain/src/project/project.ts", "react"],
    ["packages/domain/src/project/project.ts", "effect/rpc"],
    ["packages/domain/src/project/project.ts", "effect/http-api"],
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
    ["packages/deployment/src/stage.ts", "@recount/runtime-server/seed/user"],
    ["packages/deployment/src/stage.ts", "@recount/domain/project"],
    ["apps/api/src/worker.ts", "../../web/deployment.ts"],
    ["apps/web/worker.ts", "@recount/api/worker"],
    ["apps/web/worker.ts", "@recount/runtime-server/auth"],
    ["apps/landing/worker.ts", "@recount/db"],
    ["packages/domain/src/project/project-operations.ts", "#sync"],
    ["packages/domain/src/project/project-operations.ts", "../client/index.ts"],
    [
      "packages/runtime-server/src/execution/workspace-execution-layer.ts",
      "../capabilities/project/adapters.ts",
    ],
    ["packages/domain/src/billing/billing-operations.ts", "../sync/index.ts"],
    ["packages/protocol/src/rpc/project.ts", "@recount/domain/project/ports"],
    [
      "packages/protocol/src/rpc/project.ts",
      "@recount/domain/fixtures/project",
    ],
    [
      "packages/app-ui/src/features/developer-tools/clock-menu.tsx",
      "#features/time-entry/calendar/calendar-state.ts",
    ],
    [
      "packages/app-ui/src/components/app-table.tsx",
      "#features/spend/spends-table.tsx",
    ],
    ["packages/app-ui/src/features/spend/spend-page.tsx", "#routes/__root.tsx"],
    [
      "packages/app-ui/src/features/spend/spend-page.tsx",
      "#atoms/workspace-rpc.ts",
    ],
    ["packages/app-ui/src/hooks/use-sign-out.ts", "#runtime/app-rpc-client.ts"],
    [
      "packages/app-ui/src/features/client/clients-page.tsx",
      "#features/spend/spends-table.tsx",
    ],
    [
      "packages/app-ui/src/features/client/clients-page.tsx",
      "../spend/spends-table.tsx",
    ],
    [
      "packages/app-ui/src/features/spend/components/spend-row.tsx",
      "#atoms/spend.ts",
    ],
    ["packages/app-ui/src/features/spend/index.ts", "./spend-page.tsx"],
    ["packages/app-ui/src/utils/slugify.ts", "@recount/kernel"],
    ["packages/app-ui/src/utils/crop-image.ts", "#lib/date-time.ts"],
    [
      "packages/runtime-server/src/capabilities/project/project-queries.ts",
      "@recount/domain/fixtures/project",
    ],
    ["packages/domain/src/project/project.ts", "../../fixtures/project.ts"],
    ["apps/api/src/worker.ts", "@recount/runtime-server/seed/project"],
    [
      "packages/runtime-server/src/capabilities/project/project-queries.ts",
      "../../../seed/project.ts",
    ],
    ["apps/api/src/worker.ts", "../../../stacks/recount/desktop-dev.ts"],
    [
      "packages/deployment/src/storage.ts",
      "../../../stacks/recount/preview-database/seed.ts",
    ],
    ["apps/web/worker.ts", "@recount/stacks"],
  ])("rejects %s importing %s", (filename, specifier) => {
    expect(
      importOwnershipViolation(`/repo/${filename}`, specifier)
    ).toBeDefined();
  });

  it.each([...appUiRpcSeam])("lists %s, a file that exists", (file) => {
    expect(
      existsSync(
        new URL(`../../../../packages/app-ui/${file}`, import.meta.url)
      )
    ).toBe(true);
  });

  ruleTester.run("seals app-ui's atom seam", importOwnershipRule, {
    valid: [
      {
        code: `import { Atom } from "effect/reactivity";`,
        filename: "packages/app-ui/src/atoms/project.ts",
      },
      {
        code: `import { Atom } from "effect/reactivity";`,
        filename: "packages/app-ui/src/features/reports/reports-state.ts",
      },
      {
        code: `import { useAtomValue } from "@effect/atom-react";`,
        filename: "packages/app-ui/src/features/project/project-page.tsx",
      },
      {
        code: `import { appRuntime } from "#runtime/runtime.ts";`,
        filename: "packages/app-ui/tests/project/project-page.test.tsx",
      },
      {
        code: `import { env } from "#env.ts";`,
        filename: "packages/app-ui/src/runtime/runtime.ts",
      },
      {
        code: `import { useRunAction } from "#hooks/use-run-action.ts";`,
        filename: "packages/app-ui/src/components/action-button.tsx",
      },
      {
        code: `import { useRunAction } from "#hooks/use-run-action.ts";`,
        filename:
          "packages/app-ui/src/features/command-menu/use-action-entries.tsx",
      },
    ],
    invalid: [
      {
        code: `import { AsyncResult } from "effect/reactivity";`,
        errors: 1,
        filename: "packages/app-ui/src/features/project/project-page.tsx",
      },
      {
        code: `import type { Atom } from "effect/reactivity";`,
        errors: 1,
        filename: "packages/app-ui/src/components/project-card.tsx",
      },
      {
        code: `import { appRuntime } from "#runtime/runtime.ts";`,
        errors: 1,
        filename: "packages/app-ui/src/features/project/project-page.tsx",
      },
      {
        code: `import { env } from "#env.ts";`,
        errors: 1,
        filename: "packages/app-ui/src/features/project/project-page.tsx",
      },
      {
        code: `import { appAtomRegistry } from "../../atoms/app-atom-registry.ts";`,
        errors: 1,
        filename: "packages/app-ui/src/features/project/project-page.tsx",
      },
      {
        code: `import { useRunAction } from "#hooks/use-run-action.ts";`,
        errors: 1,
        filename: "packages/app-ui/src/features/project/project-page.tsx",
      },
    ],
  });

  it.each([...appUiSealedSeamAllowlist])(
    "allows %s, a file that still imports a sealed name",
    (file) => {
      const url = new URL(
        `../../../../packages/app-ui/${file}`,
        import.meta.url
      );

      const source = existsSync(url) ? readFileSync(url, "utf-8") : "";

      const imports = source.matchAll(
        /import\s+(?:type\s+)?\{(?<names>[^}]*)\}\s+from\s+"(?<specifier>[^"]+)"/gu
      );

      const sealed = [...imports].some(({ groups }) => {
        const names = (groups?.names ?? "").split(",").map(
          (name) =>
            name
              .replace(/^\s*type\s+/u, "")
              .split(" as ")[0]
              ?.trim() ?? ""
        );

        return (
          appUiSealedImport(
            `packages/app-ui/${file}`,
            groups?.specifier ?? "",
            names
          ) !== undefined
        );
      });

      expect(sealed).toBe(true);
    }
  );

  it("lists every package and app", () => {
    const workspaces = ["packages", "apps"].flatMap((kind) =>
      readdirSync(new URL(`../../../../${kind}`, import.meta.url)).filter(
        (name) =>
          existsSync(
            new URL(`../../../../${kind}/${name}/package.json`, import.meta.url)
          )
      )
    );

    expect([...workspaceImports.keys()].toSorted()).toStrictEqual(
      workspaces.toSorted()
    );
  });

  it.each([...workspaceImports])(
    "lists the same edges for %s as its package.json",
    (name, imports) => {
      const kind = existsSync(
        new URL(`../../../../packages/${name}/package.json`, import.meta.url)
      )
        ? "packages"
        : "apps";

      const manifest = Schema.decodeSync(Manifest)(
        readFileSync(
          new URL(`../../../../${kind}/${name}/package.json`, import.meta.url),
          "utf-8"
        )
      );

      const declared = Object.keys({
        ...manifest.dependencies,
        ...manifest.devDependencies,
      })
        .filter((dependency) => dependency.startsWith("@recount/"))
        .map((dependency) => dependency.slice("@recount/".length));

      expect(declared.toSorted()).toStrictEqual(imports.toSorted());
    }
  );
});
