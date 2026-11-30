import { describe } from "@effect/vitest";

import { ruleTester } from "../../recount/tests/rule-tester.ts";
import { retainNeedsStagePolicyRule } from "../rules/retain-needs-stage-policy.ts";

describe("retain-needs-stage-policy", () => {
  ruleTester.run(
    "requires a stage argument on Alchemy RemovalPolicy.retain",
    retainNeedsStagePolicyRule,
    {
      valid: [
        `import * as Alchemy from "alchemy";
        resource.pipe(Alchemy.RemovalPolicy.retain(stage === "prod"));`,
        `import { RemovalPolicy, Stage } from "alchemy";
        import { Effect } from "effect";
        resource.pipe(RemovalPolicy.retain(Stage.pipe(Effect.map((stage) => stage === "prod"))));`,
        `import { retain } from "alchemy/RemovalPolicy";
        resource.pipe(retain(isProduction));`,
        `const map = { retain: () => 1 };
        map.retain();`,
      ],
      invalid: [
        {
          code: `import * as Alchemy from "alchemy";
          resource.pipe(Alchemy.RemovalPolicy.retain());`,
          errors: [{ messageId: "policy" }],
        },
        {
          code: `import { RemovalPolicy } from "alchemy";
          resource.pipe(RemovalPolicy.retain());`,
          errors: [{ messageId: "policy" }],
        },
        {
          code: `import { retain } from "alchemy/RemovalPolicy";
          resource.pipe(retain());`,
          errors: [{ messageId: "policy" }],
        },
      ],
    }
  );
});
