import { describe, expect, test } from "vite-plus/test";

import { reportsPerCase } from "./lint-fixture.ts";

describe("effect-die-requires-error", () => {
  test("rejects defects that can never be an Error", () => {
    const reports = reportsPerCase("effect-die-requires-error", {
      allowed: [
        `Effect.die(new Error("broken"));`,
        `Effect.die(new TypeError("broken"));`,
        `Effect.die(new Error("write failed", { cause }));`,
        `Effect.die(defect);`,
        `Effect.die(makeError());`,
        `Effect.fail("recoverable");`,
      ],
      rejected: [
        `Effect.die("broken");`,
        `Effect.die(\`broken \${id}\`);`,
        `Effect.die(42);`,
        `Effect.die(true);`,
        `Effect.die(null);`,
        `Effect.die(undefined);`,
        `Effect.die({ message: "broken" });`,
        `Effect.die([]);`,
        `Effect.die();`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });
});
