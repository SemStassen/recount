import { describe } from "@effect/vitest";

import { serviceBindingNameRule } from "../rules/service-binding-name.ts";
import { ruleTester } from "./rule-tester.ts";

describe("service-binding-name", () => {
  describe("binds a yielded service to the camelCase of its name", () => {
    ruleTester.run("service-binding-name", serviceBindingNameRule, {
      valid: [
        `const run = Effect.gen(function* () { const mailer = yield* Mailer; });`,
        `const run = Effect.gen(function* () { const fileSystem = yield* FileSystem.FileSystem; });`,
        `const run = Effect.gen(function* () { const now = yield* DateTime.now; });`,
        `const run = Effect.gen(function* () { const isDev = yield* Alchemy.ALCHEMY_DEV; });`,
        `const run = Effect.gen(function* () { const stored = yield* store.get(id); });`,
      ],
      invalid: [
        {
          code: `const run = Effect.gen(function* () { const mail = yield* Mailer; });`,
          errors: 1,
        },
        {
          code: `const run = Effect.gen(function* () { const fs = yield* FileSystem.FileSystem; });`,
          errors: 1,
        },
        {
          code: `const run = Effect.gen(function* () { const repository = yield* ClientRepository; });`,
          errors: 1,
        },
      ],
    });
  });
});
