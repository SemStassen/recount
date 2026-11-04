import { describe } from "@effect/vitest";

import { noAwaitedNavigationRule } from "../rules/no-awaited-navigation.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-awaited-navigation", () => {
  ruleTester.run("rejects awaited navigation", noAwaitedNavigationRule, {
    valid: [
      `async function f() { void navigate({ to: "/" }); }`,
      `async function f() { await save(); }`,
    ],
    invalid: [
      {
        code: `async function f() { await navigate({ to: "/" }); }`,
        errors: 1,
      },
      {
        code: `async function f() { await router.navigate({ to: "/" }); }`,
        errors: 1,
      },
    ],
  });
});
