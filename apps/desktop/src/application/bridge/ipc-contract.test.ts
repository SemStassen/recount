import { assert, describe, it } from "@effect/vitest";
import { Cause, Effect, Exit, Schema } from "effect";

import { defineIpcContract } from "./ipc-contract.ts";

class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
}) {}

describe("IPC contract", () => {
  it.effect("accepts no arguments when the payload is Schema.Void", () =>
    Effect.gen(function* () {
      const noPayload = defineIpcContract("test:ready", {
        payload: Schema.Void,
        success: Schema.String,
        error: Rejected,
      });

      const handle = noPayload.handle(() => Effect.succeed("ready"));
      assert.strictEqual(yield* noPayload.decode(yield* handle()), "ready");

      const payloadError = yield* handle("unexpected").pipe(Effect.flip);
      assert.ok(Schema.isSchemaError(payloadError));

      const replyError = yield* noPayload
        .decode("malformed reply")
        .pipe(Effect.flip);

      assert.ok(Schema.isSchemaError(replyError));
    })
  );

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
      assert.ok(Cause.hasDies(exit.cause));
    })
  );
});
