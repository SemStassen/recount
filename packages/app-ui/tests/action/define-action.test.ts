import { describe, expectTypeOf, it } from "vite-plus/test";

import { defineAction } from "../../src/lib/action.ts";
import type { ActionRun } from "../../src/lib/action.ts";

type ActionRunDefinition = Parameters<typeof defineAction>[0]["run"];

describe(defineAction, () => {
  it("takes run only as a generator", () => {
    expectTypeOf<() => ActionRun>().not.toExtend<ActionRunDefinition>();
  });
});
