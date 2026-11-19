import { decodeFormOnceRule } from "../rules/decode-form-once.ts";
import { ruleTester } from "./rule-tester.ts";

const app = "packages/app-ui/src";

ruleTester.run("decode-form-once", decodeFormOnceRule, {
  valid: [
    {
      code: `const form = useAppForm({ onSubmit: ({ value }) => save(decodeForm(Fields, value)) });`,
      filename: `${app}/features/project/project-form.tsx`,
    },
    {
      code: `const fields = Schema.decodeSync(Fields)(value);`,
      filename: `${app}/features/project/project-catalog.ts`,
    },
  ],
  invalid: [
    {
      code: `const form = useAppForm({ onSubmit: ({ value }) => save(Schema.decodeSync(Fields)(value)) });`,
      errors: 1,
      filename: `${app}/features/project/project-form.tsx`,
    },
  ],
});
