import { noAtomInComponentRule } from "../rules/no-atom-in-component.ts";
import { ruleTester } from "./rule-tester.ts";

const app = "packages/app-ui/src";

ruleTester.run("no-atom-in-component", noAtomInComponentRule, {
  valid: [
    {
      code: `export const openAtom = Atom.make(false).pipe(Atom.keepAlive);`,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const value = useAtomValue(Atom.keepAlive);`,
      filename: `${app}/features/project/project-page.tsx`,
    },
    {
      code: `const atom = Atom.make(0);`,
      filename: "packages/ui/src/dialog.tsx",
    },
  ],
  invalid: [
    {
      code: `const openAtom = Atom.make(false);`,
      errors: 1,
      filename: `${app}/features/project/project-page.tsx`,
    },
    {
      code: `const saveAtom = Atom.fn((input: string) => Effect.succeed(input));`,
      errors: 1,
      filename: `${app}/components/save-button.tsx`,
    },
    {
      code: `const rowsQuery = Atom.family((id: string) => Atom.make(Effect.succeed(id)));`,
      errors: 1,
      filename: `${app}/features/project/project-page.tsx`,
    },
  ],
});
