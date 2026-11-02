import { describe } from "@effect/vitest";

import { preferRunMainRule } from "../rules/prefer-run-main.ts";
import { ruleTester } from "./rule-tester.ts";

describe("prefer-run-main", () => {
  describe("runs a module's program with runMain", () => {
    ruleTester.run("prefer-run-main", preferRunMainRule, {
      valid: [
        `BunRuntime.runMain(program);`,
        `async function load() { await Effect.runPromise(program); }`,
        `const value = await Effect.runPromise(read);`,
      ],
      invalid: [
        { code: `await Effect.runPromise(program);`, errors: 1 },
        { code: `Effect.runPromise(program);`, errors: 1 },
        { code: `await Effect.runPromiseExit(program);`, errors: 1 },
      ],
    });
  });
});
