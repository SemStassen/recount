import { describe } from "@effect/vitest";

import { oneActorPerFileRule } from "../rules/one-actor-per-file.ts";
import { ruleTester } from "./rule-tester.ts";

const workspaceOperations =
  "packages/runtime-server/src/capabilities/file/file-action-operations.ts";

describe("one-actor-per-file", () => {
  ruleTester.run(
    "keeps UserActor out of files that read WorkspaceActor",
    oneActorPerFileRule,
    {
      valid: [
        {
          code: `import { WorkspaceActor } from "@recount/kernel"; const actor = WorkspaceActor.pipe();`,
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
