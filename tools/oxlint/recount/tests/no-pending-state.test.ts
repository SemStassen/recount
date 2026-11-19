import { noPendingStateRule } from "../rules/no-pending-state.ts";
import { ruleTester } from "./rule-tester.ts";

const app = "packages/app-ui/src";

ruleTester.run("no-pending-state", noPendingStateRule, {
  valid: [
    {
      code: `const [isPending, startTransition] = useTransition();`,
      filename: `${app}/features/project/project-page.tsx`,
    },
    {
      code: `const [isOpen, setIsOpen] = useState(false);`,
      filename: `${app}/features/project/project-page.tsx`,
    },
  ],
  invalid: [
    {
      code: `const [isSaving, setIsSaving] = useState(false);`,
      errors: 1,
      filename: `${app}/features/project/project-page.tsx`,
    },
    {
      code: `const [isPendingImport, setIsPendingImport] = useState(false);`,
      errors: 1,
      filename: `${app}/features/settings/import-button.tsx`,
    },
  ],
});
