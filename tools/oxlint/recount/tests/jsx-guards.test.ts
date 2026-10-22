import { describe, expect, test } from "vite-plus/test";

import { reportsPerCase } from "./lint-fixture.ts";

describe("prefer-nullish-jsx-guard", () => {
  test("enforces nullish JSX guards without changing other undefined checks", () => {
    expect(
      reportsPerCase(
        "prefer-nullish-jsx-guard",
        [
          `const page = <p>{description != null && <p>{description}</p>}</p>;`,
          `const page = <p>{count != null && <span>{count}</span>}</p>;`,
          `const page = <p>{enabled && <Panel />}</p>;`,
          `const fallback = value !== undefined ? value : defaultValue;`,
          `const configured = key !== undefined && key.length > 0;`,
          `const panel = <Panel disabled={value !== undefined} />;`,
          `const panel = <Panel onClick={() => value !== undefined && save(value)} />;`,
        ],
        "case.tsx"
      )
    ).toStrictEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(
      reportsPerCase(
        "prefer-nullish-jsx-guard",
        [
          `const page = <p>{description !== undefined && (<p>{description}</p>)}</p>;`,
          `const page = <p>{icon !== null && <Icon />}</p>;`,
          `const page = <p>{undefined !== icon && <Icon />}</p>;`,
          `const page = <p>{null !== icon && <Icon />}</p>;`,
          `const page = <p>{icon != undefined && <Icon />}</p>;`,
          `const page = <p>{icon !== undefined && icon !== null && <Icon />}</p>;`,
          `const page = <p>{description !== undefined && <>{description}</>}</p>;`,
        ],
        "case.tsx"
      )
    ).toStrictEqual([1, 1, 1, 1, 1, 2, 1]);
  }, 20_000);
});
