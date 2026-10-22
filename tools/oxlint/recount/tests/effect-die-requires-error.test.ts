import { describe, expect, test } from "vite-plus/test";

import { lintWithRule } from "./lint-fixture.ts";

describe("effect-die-requires-error", () => {
  test("rejects defects that can never be an Error", () => {
    expect(
      lintWithRule("effect-die-requires-error", {
        valid: `
        Effect.die(new Error("broken"));
        Effect.die(new TypeError("broken"));
        Effect.die(new Error("write failed", { cause }));
        Effect.die(defect);
        Effect.die(makeError());
        Effect.fail("recoverable");
      `,
        invalid: `
        Effect.die("broken");
        Effect.die(\`broken \${id}\`);
        Effect.die(42);
        Effect.die(true);
        Effect.die(null);
        Effect.die(undefined);
        Effect.die({ message: "broken" });
        Effect.die([]);
        Effect.die();
      `,
      })
    ).toStrictEqual({ valid: 0, invalid: 9 });
  }, 20_000);
});
