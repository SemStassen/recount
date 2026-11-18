import { describe } from "@effect/vitest";

import { oneAwaitPerCallRule } from "../rules/one-await-per-call.ts";
import { ruleTester } from "./rule-tester.ts";

describe("one-await-per-call", () => {
  ruleTester.run(
    "rejects a call whose arguments run several effects",
    oneAwaitPerCallRule,
    {
      valid: [
        `async function f() { exitToast(await push(command), {}); }`,
        `async function f() { new Response(await body()); }`,
        `function* f() { yield* save(yield* load(id)); }`,
        `async function f() { const a = await first(); const b = await second(); merge(a, b); }`,
      ],
      invalid: [
        {
          code: `async function f() { merge(await first(), await second()); }`,
          errors: 1,
        },
        {
          code: `function* f() { merge(yield* first, yield* second); }`,
          errors: 1,
        },
        {
          code: `async function f() { new Pair(await first(), await second()); }`,
          errors: 1,
        },
      ],
    }
  );
});
