import { assert, describe, expect, it } from "@effect/vitest";
import { Cause, Effect, Exit, Schema } from "effect";

import { defineIpcContract } from "./define-ipc-contract.ts";

class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
}) {}

describe("IPC contract", () => {
  it.effect("keeps handler defects out of expected failure replies", () =>
    Effect.gen(function* () {
      const defect = new Error("broken handler");

      const operation = defineIpcContract("test:status", {
        payload: Schema.Void,
        success: Schema.String,
        error: Rejected,
      });

      const handle = operation.handle(() => Effect.die(defect));
      const exit = yield* handle().pipe(Effect.exit);
      assert.ok(Exit.isFailure(exit));
      expect(Cause.hasDies(exit.cause)).toBe(true);
    })
  );
});
