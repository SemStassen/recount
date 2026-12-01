import { describe } from "@effect/vitest";

import { noTaggedUnionGuardsRule } from "../rules/no-tagged-union-guards.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-tagged-union-guards", () => {
  ruleTester.run(
    "rejects a tagged union guard in place of a tag check",
    noTaggedUnionGuardsRule,
    {
      valid: [
        `outcomes.every(SyncPushOutcome.isAnyOf(["Rejected"]));`,
        `if (workspaceMember.status !== "active") {}`,
        `Schema.is(CaptureStatus.cases.Ready)(input);`,
        `const guards = routeGuards.admin;`,
      ],
      invalid: [
        { code: `outcomes.find(SyncPushOutcome.guards.Rejected);`, errors: 1 },
        {
          code: `if (WorkspaceMember.guards.active(workspaceMember)) {}`,
          errors: 1,
        },
      ],
    }
  );
});
