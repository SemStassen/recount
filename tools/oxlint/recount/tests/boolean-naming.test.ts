import { describe } from "@effect/vitest";

import { booleanNamingRule } from "../rules/boolean-naming.ts";
import { ruleTester } from "./rule-tester.ts";

describe("boolean-naming", () => {
  describe("requires boolean bindings to read as predicates", () => {
    ruleTester.run("boolean-naming", booleanNamingRule, {
      valid: [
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
      ],
      invalid: [
        { code: `const active = true;`, errors: 1 },
        { code: `let enabled: boolean;`, errors: 1 },
        { code: `const editable = !readOnly;`, errors: 1 },
        { code: `const matches = count === 0;`, errors: 1 },
        { code: `const bigger = count > 0;`, errors: 1 },
        { code: `const present = "key" in object;`, errors: 1 },
        { code: `const instance = object instanceof Panel;`, errors: 1 },
        { code: `const combined = true && false;`, errors: 1 },
        { code: `const conditional = condition ? true : false;`, errors: 1 },
        { code: `const island = false;`, errors: 1 },
        { code: `const isactive = true;`, errors: 1 },
        { code: `function update(enabled: boolean) {}`, errors: 1 },
        { code: `function update(editable = false) {}`, errors: 1 },
        { code: `const typed: boolean = true;`, errors: 1 },
        { code: `const { active: selected = false } = flags;`, errors: 1 },
        { code: `const disabled = false;`, errors: 1 },
        {
          code: `const { disabled: buttonDisabled = false } = props;`,
          errors: 1,
        },
        { code: `const { [key]: checked = false } = props;`, errors: 1 },
        { code: `const [visible = false] = values;`, errors: 1 },
      ],
    });
  });
});
