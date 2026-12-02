import { describe } from "@effect/vitest";

import { noGeneratorInComponentRule } from "../rules/no-generator-in-component.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-generator-in-component", () => {
  ruleTester.run(
    "forbids inline generator functions inside React components and hooks",
    noGeneratorInComponentRule,
    {
      valid: [
        {
          filename: "packages/app-ui/src/features/project/create-project.tsx",
          code: `
            const submit = Effect.fnUntraced(function* (value: string) {
              yield* Effect.void;
            });
            export function CreateProjectDialog() {
              const onSubmit = (value: string) => submit(value);
              return null;
            }
          `,
        },
        {
          filename: "packages/app-ui/src/features/project/project-actions.ts",
          code: `
            export const deleteProjectAction = defineAction({
              id: "project.delete",
              run: Effect.fnUntraced(function* () {
                yield* Effect.void;
              }),
            });
          `,
        },
      ],
      invalid: [
        {
          filename: "packages/app-ui/src/features/project/create-project.tsx",
          code: `
            export function CreateProjectDialog() {
              const onSubmit = Effect.fnUntraced(function* () {
                yield* Effect.void;
              });
              return null;
            }
          `,
          errors: [{ messageId: "generatorInComponent" }],
        },
        {
          filename: "packages/app-ui/src/features/time-entry/use-writes.ts",
          code: `
            export function useWrites() {
              return () => Effect.gen(function* () {
                yield* Effect.void;
              });
            }
          `,
          errors: [{ messageId: "generatorInComponent" }],
        },
      ],
    }
  );
});
