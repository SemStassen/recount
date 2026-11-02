import { describe } from "@effect/vitest";

import { noAwaitInArgumentsRule } from "../rules/no-await-in-arguments.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-await-in-arguments", () => {
  describe("rejects an await passed straight to a function", () => {
    ruleTester.run("no-await-in-arguments", noAwaitInArgumentsRule, {
      valid: [
        `async function f() { const exit = await push(command); exitToast(exit, {}); }`,
        `async function f() { return await push(command); }`,
      ],
      invalid: [
        {
          code: `async function f() { exitToast(await push(command), {}); }`,
          errors: 1,
        },
        {
          code: `async function f() { new Response(await body()); }`,
          errors: 1,
        },
      ],
    });
  });
});
