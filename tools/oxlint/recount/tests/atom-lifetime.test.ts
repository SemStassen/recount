import { atomLifetimeRule } from "../rules/atom-lifetime.ts";
import { ruleTester } from "./rule-tester.ts";

const app = "packages/app-ui/src";

ruleTester.run("atom-lifetime", atomLifetimeRule, {
  valid: [
    {
      code: `export const openAtom = Atom.make(false).pipe(Atom.keepAlive);`,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const draftAtom = Atom.make({ name: "" }).pipe(Atom.setIdleTTL("1 minute"));`,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const runsAtom = Atom.make(HashMap.empty()).pipe(Atom.withLabel("runs")).pipe(Atom.keepAlive);`,
      filename: `${app}/action/pending-action-runs.ts`,
    },
    {
      code: `const selectedAtom = pipe(Atom.make(Option.none()), Atom.keepAlive);`,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `export const projectQuery = Atom.make(Effect.succeed(1));`,
      filename: `${app}/features/project/project-query.ts`,
    },
    {
      code: `function make() { const openAtom = Atom.make(false); return openAtom; }`,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const openAtom = Atom.make(false);`,
      filename: "packages/ui/src/dialog-state.ts",
    },
  ],
  invalid: [
    {
      code: `export const openAtom = Atom.make(false);`,
      errors: 1,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const selectionAtom = Atom.make<string | null>(null).pipe(Atom.withLabel("selection"));`,
      errors: 1,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const runsAtom = Atom.make(HashMap.empty());`,
      errors: 1,
      filename: `${app}/action/pending-action-runs.ts`,
    },
    {
      code: `const selectedAtom = Atom.make(Option.none()).pipe(Atom.withLabel("selected")).pipe(Atom.withLabel("again"));`,
      errors: 1,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const namesAtom = Atom.make([] satisfies ReadonlyArray<string>);`,
      errors: 1,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const idsAtom = Atom.make(new Set<string>());`,
      errors: 1,
      filename: `${app}/features/project/project-state.ts`,
    },
    {
      code: `const viewAtom = Atom.kvs({ key: "view" });`,
      errors: 1,
      filename: `${app}/atoms/device-settings.ts`,
    },
  ],
});
