import { describe } from "@effect/vitest";

import { noCompoundTernaryRule } from "../rules/no-compound-ternary.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-compound-ternary", () => {
  ruleTester.run(
    "asks for an if when a condition joins checks",
    noCompoundTernaryRule,
    {
      valid: [
        `const label = isOpen ? "Close" : "Open";`,
        `const name = (user ?? fallback) ? user.name : null;`,
        `const view = isReady && hasRows ? <Table /> : <Empty />;`,
        `const view = <div>{isReady && hasRows ? "Ready" : "Waiting"}</div>;`,
      ],
      invalid: [
        {
          code: `const url = parsed !== null && allowed ? parsed.href : undefined;`,
          errors: 1,
        },
        {
          code: `const role = isOwner || isAdmin ? "manager" : "member";`,
          errors: 1,
        },
        {
          code: `const view = <ul>{rows.map((row) => row.a && row.b ? "both" : "one")}</ul>;`,
          errors: 1,
        },
      ],
    }
  );
});
