import { describe } from "@effect/vitest";

import { preferEffectGenRule } from "../rules/prefer-effect-gen.ts";
import { ruleTester } from "./rule-tester.ts";

describe("prefer-effect-gen", () => {
  describe("rejects pipes that chain more than one inline success step", () => {
    ruleTester.run("prefer-effect-gen", preferEffectGenRule, {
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
    });
  });
});
