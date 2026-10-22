import { assert, describe, expect, it } from "@effect/vitest";
import { Cause, Effect, Exit, Schema } from "effect";

import { defineIpcContract } from "./define-ipc-contract.ts";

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
      expect(yield* noPayload.decode(yield* handle())).toBe("ready");

      const payloadError = yield* handle("unexpected").pipe(Effect.flip);
      expect(payloadError).toBeInstanceOf(Schema.SchemaError);

      const replyError = yield* noPayload
        .decode("malformed reply")
        .pipe(Effect.flip);

      expect(replyError).toBeInstanceOf(Schema.SchemaError);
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
      expect(Cause.hasDies(exit.cause)).toBe(true);
    })
  );
});
