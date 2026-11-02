import { describe } from "@effect/vitest";

import { effectFnWrapperPipeableRule } from "../rules/effect-fn-wrapper-pipeable.ts";
import { ruleTester } from "./rule-tester.ts";

describe("effect-fn-wrapper-pipeable", () => {
  describe("passes a wrapper of the whole body as a trailing argument", () => {
    ruleTester.run("effect-fn-wrapper-pipeable", effectFnWrapperPipeableRule, {
      valid: [
        `const update = Effect.fn("Clients.update")(function* () { return yield* repository.update(); }, transaction.run);`,
        `const create = Effect.fn("Workspaces.create")(function* () { yield* check; return yield* transaction.run(Effect.gen(function* () { return 1; })); });`,
        `const run = Effect.gen(function* () { return yield* transaction.run(Effect.gen(function* () { return 1; })); });`,
      ],
      invalid: [
        {
          code: `const update = Effect.fn("Clients.update")(function* () { return yield* transaction.run(Effect.gen(function* () { return 1; })); });`,
          errors: 1,
        },
        {
          code: `const update = Effect.fnUntraced(function* () { return yield* transaction.run(Effect.gen(function* () { return 1; })); });`,
          errors: 1,
        },
      ],
    });
  });
});
