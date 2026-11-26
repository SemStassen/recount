import { describe } from "@effect/vitest";

import { preferEffectFnRule } from "../rules/prefer-effect-fn.ts";
import { ruleTester } from "./rule-tester.ts";

describe("prefer-effect-fn", () => {
  ruleTester.run(
    "rejects named functions that return Effect.gen",
    preferEffectFnRule,
    {
      valid: [
        `const archive = Effect.fn("Clients.archive")(function* (id) { yield* store.archive(id); });`,
        `const archive = Effect.fnUntraced(function* (id) { yield* store.archive(id); });`,
        `it.effect("archives", () => Effect.gen(function* () { yield* archive(id); }));`,
        `const program = Effect.gen(function* () { yield* archive(id); });`,
        `const archive = (id) => store.archive(id).pipe(Effect.orDie);`,
        `const operation = makeWorkspaceActionOperation(command, actor, { prepare: read, apply: (command, { prepared }) => Effect.gen(function* () { yield* store.save(prepared); }) });`,
      ],
      invalid: [
        {
          code: `const archive = (id) => Effect.gen(function* () { yield* store.archive(id); });`,
          errors: 1,
        },
        {
          code: `const archive = (id) => Effect.gen(function* () { yield* store.archive(id); }).pipe(Effect.orDie);`,
          errors: 1,
        },
        {
          code: `function archive(id) { return Effect.gen(function* () { yield* store.archive(id); }); }`,
          errors: 1,
        },
        {
          code: `const clients = { archive: (id) => Effect.gen(function* () { yield* store.archive(id); }) };`,
          errors: 1,
        },
        {
          code: `const clients = makeClients({ archive: (id) => Effect.gen(function* () { yield* store.archive(id); }) });`,
          errors: 1,
        },
      ],
    }
  );
});
