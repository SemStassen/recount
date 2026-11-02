import { describe } from "@effect/vitest";

import { preferNullishJsxGuardRule } from "../rules/prefer-nullish-jsx-guard.ts";
import { ruleTester } from "./rule-tester.ts";

describe("prefer-nullish-jsx-guard", () => {
  describe("enforces nullish JSX guards without changing other undefined checks", () => {
    ruleTester.run("prefer-nullish-jsx-guard", preferNullishJsxGuardRule, {
      valid: [
        `const page = <p>{description != null && <p>{description}</p>}</p>;`,
        `const page = <p>{count != null && <span>{count}</span>}</p>;`,
        `const page = <p>{enabled && <Panel />}</p>;`,
        `const fallback = value !== undefined ? value : defaultValue;`,
        `const configured = key !== undefined && key.length > 0;`,
        `const panel = <Panel disabled={value !== undefined} />;`,
        `const panel = <Panel onClick={() => value !== undefined && save(value)} />;`,
        `const page = <p>{icon != null ? <Icon /> : null}</p>;`,
        `const page = <p>{icon == null ? null : <Icon />}</p>;`,
        `const label = value === undefined ? "None" : String(value);`,
      ],
      invalid: [
        {
          code: `const page = <p>{description !== undefined && (<p>{description}</p>)}</p>;`,
          errors: 1,
        },
        { code: `const page = <p>{icon !== null && <Icon />}</p>;`, errors: 1 },
        {
          code: `const page = <p>{undefined !== icon && <Icon />}</p>;`,
          errors: 1,
        },
        { code: `const page = <p>{null !== icon && <Icon />}</p>;`, errors: 1 },
        {
          code: `const page = <p>{icon != undefined && <Icon />}</p>;`,
          errors: 1,
        },
        {
          code: `const page = <p>{icon !== undefined && icon !== null && <Icon />}</p>;`,
          errors: 2,
        },
        {
          code: `const page = <p>{description !== undefined && <>{description}</>}</p>;`,
          errors: 1,
        },
        {
          code: `const page = <p>{icon !== undefined ? <Icon /> : null}</p>;`,
          errors: 1,
        },
        {
          code: `const page = <p>{icon === null ? null : <Icon />}</p>;`,
          errors: 1,
        },
        {
          code: `const page = <p>{icon == undefined ? <Empty /> : <Icon />}</p>;`,
          errors: 1,
        },
      ],
    });
  });
});
