import { describe } from "@effect/vitest";

import { capabilityNameRule } from "../rules/capability-name.ts";
import { ruleTester } from "./rule-tester.ts";

describe("capability-name", () => {
  ruleTester.run(
    "names app-ui features and atoms by the singular capability id",
    capabilityNameRule,
    {
      valid: [
        { code: "", filename: "packages/app-ui/src/atoms/project.ts" },
        {
          code: "",
          filename:
            "packages/app-ui/src/features/time-entry/time-entries-page.tsx",
        },
        {
          code: "",
          filename: "packages/app-ui/src/features/reports/reports-page.tsx",
        },
        { code: "", filename: "packages/app-ui/src/atoms/settings.ts" },
        { code: "", filename: "packages/ui/src/atoms/projects.ts" },
      ],
      invalid: [
        {
          code: "",
          errors: 1,
          filename: "packages/app-ui/src/atoms/projects.ts",
        },
        {
          code: "",
          errors: 1,
          filename: "packages/app-ui/src/atoms/activities.ts",
        },
        {
          code: "",
          errors: 1,
          filename:
            "packages/app-ui/src/features/time-entries/time-entries-page.tsx",
        },
      ],
    }
  );
});
