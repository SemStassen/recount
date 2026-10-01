import { assert, describe, it } from "@effect/vitest";
import { Cause, Effect, Exit, Schema } from "effect";

import { defineIpcOperation } from "./define-ipc-operation.ts";

class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
}) {}

const operation = defineIpcOperation({
  payload: Schema.Tuple([Schema.NumberFromString]),
  success: Schema.NumberFromString,
  error: Rejected,
});

describe("IPC operation", () => {
  it.effect(
    "decodes payloads and round-trips encoded successes through structured clone",
    () =>
      Effect.gen(function* () {
        const handle = operation.handle((value) => Effect.succeed(value + 1));
        const wire = structuredClone(yield* handle("41"));

        assert.strictEqual(yield* operation.decode(wire), 42);
      })
  );

  it.effect(
    "reconstructs typed errors and their fields after structured clone",
    () =>
      Effect.gen(function* () {
        const handle = operation.handle(() =>
          Effect.fail(new Rejected({ reason: "denied" }))
        );

        const wire = structuredClone(yield* handle("1"));
        const error = yield* operation.decode(wire).pipe(Effect.flip);
        assert.ok(error instanceof Rejected);
        assert.strictEqual(error.reason, "denied");
      })
  );

  it.effect("keeps handler defects out of expected failure replies", () =>
    Effect.gen(function* () {
      const defect = new Error("broken handler");
      const handle = operation.handle(() => Effect.die(defect));
      const exit = yield* handle("1").pipe(Effect.exit);
      assert.ok(Exit.isFailure(exit));
      assert.ok(Cause.hasDies(exit.cause));
    })
  );
});
