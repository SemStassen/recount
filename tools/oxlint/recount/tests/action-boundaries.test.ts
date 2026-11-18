import { describe } from "@effect/vitest";

import { actionBoundariesRule } from "../rules/action-boundaries.ts";
import { ruleTester } from "./rule-tester.ts";

describe("action-boundaries", () => {
  ruleTester.run(
    "keeps actions in action files and confirmation in the context",
    actionBoundariesRule,
    {
      valid: [
        {
          filename: "/src/features/projects/project-actions.ts",
          code: `const archiveProject = defineAction({});`,
        },
        {
          filename: "/src/hooks/use-action-context.ts",
          code: `import { confirmAction } from "#components/confirm-dialog.tsx";`,
        },
        {
          filename: "/src/features/members/leave-dialog.tsx",
          code: `import { ConfirmDialogContent } from "#components/confirm-dialog.tsx";`,
        },
      ],
      invalid: [
        {
          filename: "/src/features/projects/project-page.tsx",
          code: `const archiveProject = defineAction({});`,
          errors: 1,
        },
        {
          filename: "/src/features/projects/project-actions.ts",
          code: `import { confirmAction } from "#components/confirm-dialog.tsx";`,
          errors: 1,
        },
      ],
    }
  );
});
