import { noExitMatchToastRule } from "../rules/no-exit-match-toast.ts";
import { ruleTester } from "./rule-tester.ts";

const app = "packages/app-ui/src";

ruleTester.run("no-exit-match-toast", noExitMatchToastRule, {
  valid: [
    {
      code: `exitToast(exit, { failure: "Couldn't save" });`,
      filename: `${app}/features/project/project-page.tsx`,
    },
    {
      code: `Exit.match(decoded, { onFailure: (cause) => Exit.failCause(cause), onSuccess: (value) => value });`,
      filename: `${app}/atoms/rpc.ts`,
    },
  ],
  invalid: [
    {
      code: `Exit.match(exit, {
  onFailure: () => { toastManager.add({ type: "error", title: "Couldn't save" }); },
  onSuccess: () => {},
});`,
      errors: 1,
      filename: `${app}/features/project/project-page.tsx`,
    },
  ],
});
