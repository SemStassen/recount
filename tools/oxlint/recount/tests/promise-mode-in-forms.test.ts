import { promiseModeInFormsRule } from "../rules/promise-mode-in-forms.ts";
import { ruleTester } from "./rule-tester.ts";

const app = "packages/app-ui/src";

ruleTester.run("promise-mode-in-forms", promiseModeInFormsRule, {
  valid: [
    {
      code: `const create = useAtomSet(createMutation, { mode: "promiseExit" });
const form = useAppForm({ onSubmit: async () => { await create({}); } });`,
      filename: `${app}/features/project/create-project-form.tsx`,
    },
    {
      code: `const setOpen = useAtomSet(openAtom);`,
      filename: `${app}/features/project/project-page.tsx`,
    },
  ],
  invalid: [
    {
      code: `const archive = useWorkspaceAtomSet(archiveMutation, { mode: "promiseExit" });`,
      errors: 1,
      filename: `${app}/features/project/archive-button.tsx`,
    },
    {
      code: `const [, send] = useAtom(sendMutation, { mode: "promise" });`,
      errors: 1,
      filename: `${app}/features/project/send-button.tsx`,
    },
  ],
});
