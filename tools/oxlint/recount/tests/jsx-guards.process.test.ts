import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("prefer-nullish-jsx-guard", () => {
  test("enforces nullish JSX guards without changing other undefined checks", () => {
    const reports = reportsPerCase(
      "prefer-nullish-jsx-guard",
      {
        allowed: [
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
        rejected: [
          `const page = <p>{description !== undefined && (<p>{description}</p>)}</p>;`,
          `const page = <p>{icon !== null && <Icon />}</p>;`,
          `const page = <p>{undefined !== icon && <Icon />}</p>;`,
          `const page = <p>{null !== icon && <Icon />}</p>;`,
          `const page = <p>{icon != undefined && <Icon />}</p>;`,
          `const page = <p>{icon !== undefined && icon !== null && <Icon />}</p>;`,
          `const page = <p>{description !== undefined && <>{description}</>}</p>;`,
          `const page = <p>{icon !== undefined ? <Icon /> : null}</p>;`,
          `const page = <p>{icon === null ? null : <Icon />}</p>;`,
          `const page = <p>{icon == undefined ? <Empty /> : <Icon />}</p>;`,
        ],
      },
      "case.tsx"
    );

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1, 2, 1, 1, 1, 1]);
  });
});
