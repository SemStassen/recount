import { describe } from "@effect/vitest";

import { effectFnStyleRule } from "../rules/effect-fn-style.ts";
import { ruleTester } from "./rule-tester.ts";

describe("effect-fn-style", () => {
  ruleTester.run(
    "rejects named functions that return Effect.gen",
    effectFnStyleRule,
    {
      valid: [
        `const archive = Effect.fn("Clients.archive")(function* (id) { yield* store.archive(id); });`,
        `const archive = Effect.fnUntraced(function* (id) { yield* store.archive(id); });`,
        `it.effect("archives", () => Effect.gen(function* () { yield* archive(id); }));`,
        `const program = Effect.gen(function* () { yield* archive(id); });`,
        `const archive = (id) => store.archive(id).pipe(Effect.orDie);`,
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

  ruleTester.run(
    "passes a wrapper of the whole body as a trailing argument",
    effectFnStyleRule,
    {
      valid: [
        `const update = Effect.fn("Clients.update")(function* () { return yield* repository.update(); }, withTransaction);`,
        `const create = Effect.fn("Workspaces.create")(function* () { yield* check; return yield* withTransaction(Effect.gen(function* () { return 1; })); });`,
        `const run = Effect.gen(function* () { return yield* withTransaction(Effect.gen(function* () { return 1; })); });`,
      ],
      invalid: [
        {
          code: `const update = Effect.fn("Clients.update")(function* () { return yield* withTransaction(Effect.gen(function* () { return 1; })); });`,
          errors: 1,
        },
        {
          code: `const update = Effect.fnUntraced(function* () { return yield* withTransaction(Effect.gen(function* () { return 1; })); });`,
          errors: 1,
        },
      ],
    }
  );

  ruleTester.run(
    "rejects pipes that chain more than one inline success step",
    effectFnStyleRule,
    {
      valid: [
        `find(id).pipe(Effect.orDie, Effect.withSpan("find"));`,
        `find(id).pipe(Effect.orDie, Effect.flatMap(Effect.fromOption(() => new NotFound())));`,
        `find(id).pipe(Effect.map((row) => row.name), Effect.orDie);`,
        `send().pipe(Effect.tapError((e) => log(e)), Effect.mapError(() => new Failed()));`,
        `send().pipe(Effect.tapCause((c) => log(c)), Effect.tap((r) => log(r)));`,
        `events.pipe(Stream.map((e) => e.id), Stream.filter((id) => id > 0));`,
      ],
      invalid: [
        {
          code: `find(id).pipe(Effect.map((row) => row.name), Effect.flatMap((name) => save(name)));`,
          errors: 1,
        },
        {
          code: `find(id).pipe(Effect.orDie, Effect.tap((row) => log(row)), Effect.andThen(function () { return done; }));`,
          errors: 1,
        },
      ],
    }
  );
});
