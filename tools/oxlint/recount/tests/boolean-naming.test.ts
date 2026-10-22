import { describe, expect, test } from "vite-plus/test";

import { reportsPerCase } from "./lint-fixture.ts";

describe("boolean-naming", () => {
  test("requires boolean bindings to read as predicates", () => {
    expect(
      reportsPerCase(
        "boolean-naming",
        [
          `const isActive = true;`,
          `let hasEntries: boolean;`,
          `const canEdit = !readOnly;`,
          `const shouldSave = count > 0;`,
          `const willRetry = (attempt !== 0);`,
          `const didFinish = true && false;`,
          `const doesMatch = condition ? true : false;`,
          `function update(isEnabled: boolean, canSave = false) {}`,
          `const active = getActive();`,
          `const label = ready && "ready";`,
          `const result = ready || false;`,
          `const count = 1;`,
          `const name = "active";`,
          `const flags = { active: true };`,
          `type Props = { disabled: boolean; active?: boolean };`,
          `class Panel { disabled: boolean = false; }`,
          `const panel = <Panel disabled />;`,
          `function SubmitButton({ disabled = false, ...props }: Props) {
            return <button {...props} disabled={disabled} />;
          }`,
          `const { checked = false, readOnly = false } = inputProps;`,
          `const { disabled: disabled = false } = buttonProps;`,
          `const { "disabled": disabled = false } = buttonProps;`,
          `const { ["disabled"]: disabled = false } = buttonProps;`,
          `const { input: { required = false } } = props;`,
          `const { disabled: isDisabled = false } = buttonProps;`,
          `const value: string | boolean = false;`,
          `// oxlint-disable-next-line recount/boolean-naming
          const external = true;`,
        ],
        "case.tsx"
      )
    ).toStrictEqual(Array.from({ length: 26 }, () => 0));
    expect(
      reportsPerCase(
        "boolean-naming",
        [
          `const active = true;`,
          `let enabled: boolean;`,
          `const editable = !readOnly;`,
          `const matches = count === 0;`,
          `const bigger = count > 0;`,
          `const present = "key" in object;`,
          `const instance = object instanceof Panel;`,
          `const combined = true && false;`,
          `const conditional = condition ? true : false;`,
          `const island = false;`,
          `const isactive = true;`,
          `function update(enabled: boolean) {}`,
          `function update(editable = false) {}`,
          `const typed: boolean = true;`,
          `const { active: selected = false } = flags;`,
          `const disabled = false;`,
          `const { disabled: buttonDisabled = false } = props;`,
          `const { [key]: checked = false } = props;`,
          `const [visible = false] = values;`,
        ],
        "case.tsx"
      )
    ).toStrictEqual(Array.from({ length: 19 }, () => 1));
  }, 20_000);
});
