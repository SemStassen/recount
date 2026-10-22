import { describe, expect, test } from "vite-plus/test";

import { lintWithRule } from "./lint-fixture.ts";

describe("effect-all-requires-concurrency", () => {
  test("requires a literal concurrency option", () => {
    expect(
      lintWithRule("effect-all-requires-concurrency", {
        valid: `
        Effect.all(effects, { concurrency: 10 });
        Effect.all(effects, { discard: true, concurrency: "unbounded" });
        Effect.all(effects, { concurrency: getConcurrency() });
        Other.all(effects);
      `,
        invalid: `
        Effect.all([Effect.succeed({ concurrency: 10 })]);
        Effect.all(effects);
        Effect.all(effects, {});
        Effect.all(effects, { discard: true });
        Effect.all(effects, options);
        Effect.all(effects, { ...options });
      `,
      })
    ).toStrictEqual({ valid: 0, invalid: 6 });
  }, 20_000);
});
