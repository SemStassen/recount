import { describe } from "@effect/vitest";

import { useMutateDestructuredRule } from "../rules/use-mutate-destructured.ts";
import { ruleTester } from "./rule-tester.ts";

describe("use-mutate-destructured", () => {
  ruleTester.run(
    "destructures useMutate in a const declaration",
    useMutateDestructuredRule,
    {
      valid: [
        `const { mutate, isPending } = useMutate();`,
        `const { mutate } = useMutate();`,
        `export function useMutate() {}`,
      ],
      invalid: [
        {
          code: `const update = useMutate();`,
          errors: 1,
        },
        {
          code: `let { mutate } = useMutate();`,
          errors: 1,
        },
        {
          code: `const exit = useMutate().mutate(command);`,
          errors: 1,
        },
      ],
    }
  );
});
