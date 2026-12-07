import { describe } from "@effect/vitest";

import { capabilityRolesRule } from "../rules/capability-roles.ts";
import { ruleTester } from "./rule-tester.ts";

const workspaceOperations =
  "packages/runtime-server/src/capabilities/file/file-server-only-operations.ts";

describe("capability-roles", () => {
  ruleTester.run(
    "keeps Operations off Queries and off other capabilities' repositories",
    capabilityRolesRule,
    {
      valid: [
        {
          code: `import { ProjectRepository } from "./project-repository.ts";`,
          filename: "packages/domain/src/project/project-sync-operations.ts",
        },
        {
          code: `import { ClientLookupRepository } from "#client";`,
          filename: "packages/domain/src/project/project-sync-operations.ts",
        },
        {
          code: `import { ClientSyncOperations } from "../client/index.ts";`,
          filename: "packages/domain/src/project/project-sync-operations.ts",
        },
      ],
      invalid: [
        {
          code: `import { ClientRepository } from "#client/ports";`,
          errors: 1,
          filename: "packages/domain/src/project/project-sync-operations.ts",
        },
        {
          code: `import { ClientQueries } from "@recount/runtime-server/client";`,
          errors: 1,
          filename: "packages/domain/src/project/project-sync-operations.ts",
        },
      ],
    }
  );

  ruleTester.run(
    "keeps Queries off repositories, lookups and Operations",
    capabilityRolesRule,
    {
      valid: [
        {
          code: `import { Database } from "@recount/db";`,
          filename:
            "packages/runtime-server/src/capabilities/import/import-queries.ts",
        },
        {
          code: `import { ClientRow } from "@recount/domain/client/ports";`,
          filename:
            "packages/runtime-server/src/capabilities/import/import-queries.ts",
        },
      ],
      invalid: [
        {
          code: `import { ClientLinkRepository } from "./client/client-link-repository.ts";`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/import/import-queries.ts",
        },
        {
          code: `import { ClientLookupRepository } from "@recount/domain/client";`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/import/import-queries.ts",
        },
        {
          code: `import { ImportServerOnlyOperations } from "./import-server-only-operations.ts";`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/import/import-queries.ts",
        },
      ],
    }
  );

  ruleTester.run(
    "keeps UserActor out of files that read WorkspaceActor",
    capabilityRolesRule,
    {
      valid: [
        {
          code: `import { WorkspaceActor } from "@recount/kernel"; const actor = WorkspaceActor.pipe();`,
          filename: workspaceOperations,
        },
        {
          code: `import { WorkspaceActor } from "@recount/kernel"; const meta = { UserActor: "label" };`,
          filename: workspaceOperations,
        },
        {
          code: `import { UserActor } from "@recount/kernel"; const actor = UserActor.pipe();`,
          filename:
            "packages/runtime-server/src/capabilities/workspace/workspace-creation-operations.ts",
        },
        {
          code: `import { UserActor, WorkspaceActor } from "@recount/kernel";`,
          filename: "packages/runtime-server/src/rpc/middleware/workspace.ts",
        },
        {
          code: `import { UserActor, WorkspaceActor } from "@recount/kernel";`,
          filename: "packages/runtime-server/tests/harness/runtime.ts",
        },
      ],
      invalid: [
        {
          code: `import { UserActor, WorkspaceActor } from "@recount/kernel";`,
          errors: 1,
          filename: workspaceOperations,
        },
        {
          code: `import * as kernel from "@recount/kernel"; const actors = [kernel.WorkspaceActor, kernel.UserActor];`,
          errors: 1,
          filename: "packages/domain/src/project/project-sync-operations.ts",
        },
        {
          code: `import type { UserActor } from "@recount/kernel"; import { WorkspaceActor } from "@recount/kernel"; type Actor = typeof UserActor.Service;`,
          errors: 1,
          filename: workspaceOperations,
        },
      ],
    }
  );
});
