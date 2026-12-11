import { assert, describe, expect, it } from "@effect/vitest";
import * as TimeRange from "@recount/kernel/time-range";
import { Cause, DateTime, Effect, Exit, Schema } from "effect";

import { defineIpcContract } from "./define-ipc-contract.ts";

class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
}) {}

const nextDay = defineIpcContract("test/next-day", {
  payload: Schema.Struct({ day: Schema.DateTimeUtc }),
  success: Schema.DateTimeUtc,
  error: Rejected,
});

/** Both ends of one request, with the arguments and reply crossing as Electron sends them. */
const roundTrip = <A, E>(
  handle: (...args: ReadonlyArray<Schema.Json>) => Effect.Effect<Schema.Json>,
  args: ReadonlyArray<Schema.Json>,
  decode: (raw: Schema.Json) => Effect.Effect<A, E>
) =>
  handle(...structuredClone(args)).pipe(
    Effect.map((raw) => structuredClone(raw)),
    Effect.flatMap(decode)
  );

describe("IPC contract", () => {
  it.effect("carries domain values across the wire as JSON", () =>
    Effect.gen(function* () {
      const day = DateTime.makeUnsafe("2026-06-09T00:00:00Z");
      const args = yield* nextDay.encodeArgs({ day });

      expect(args).toStrictEqual([{ day: "2026-06-09T00:00:00.000Z" }]);

      const handle = nextDay.handle(({ day: received }) =>
        Effect.succeed(DateTime.add(received, { days: 1 }))
      );

      const next = yield* roundTrip(
        (...rawArgs) => handle(...rawArgs).pipe(Effect.orDie),
        args,
        nextDay.decode
      );

      expect(next).toStrictEqual(DateTime.makeUnsafe("2026-06-10T00:00:00Z"));
    })
  );

  it.effect("returns an expected failure as that error", () =>
    Effect.gen(function* () {
      const handle = nextDay.handle(() =>
        Effect.fail(new Rejected({ reason: "closed" }))
      );

      const args = yield* nextDay.encodeArgs({ day: DateTime.nowUnsafe() });

      const error = yield* roundTrip(
        (...rawArgs) => handle(...rawArgs).pipe(Effect.orDie),
        args,
        nextDay.decode
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(new Rejected({ reason: "closed" }));
    })
  );

  it.effect("refuses a payload whose value object breaks its check", () =>
    Effect.gen(function* () {
      const listForRange = defineIpcContract("test/list-for-range", {
        payload: Schema.Struct({ range: TimeRange.Schema }),
        success: Schema.Void,
        error: Rejected,
      });

      const handle = listForRange.handle(() => Effect.void);
      const nine = "2026-06-09T09:00:00.000Z";
      const ten = "2026-06-09T10:00:00.000Z";

      const forward = yield* handle({ range: { start: nine, end: ten } }).pipe(
        Effect.exit
      );

      const backwards = yield* handle({
        range: { start: ten, end: nine },
      }).pipe(Effect.exit);

      assert.ok(Exit.isSuccess(forward));
      assert.ok(Exit.isFailure(backwards));
    })
  );

  it.effect("sends no arguments for a Void payload, also when annotated", () =>
    Effect.gen(function* () {
      const plain = defineIpcContract("test/status", {
        payload: Schema.Void,
        success: Schema.String,
        error: Rejected,
      });

      const annotated = defineIpcContract("test/annotated", {
        payload: Schema.Void.annotate({ description: "No input" }),
        success: Schema.String,
        error: Rejected,
      });

      expect(yield* plain.encodeArgs()).toStrictEqual([]);
      expect(yield* annotated.encodeArgs()).toStrictEqual([]);
    })
  );

  it.effect("keeps handler defects out of expected failure replies", () =>
    Effect.gen(function* () {
      const defect = new Error("broken handler");

      const operation = defineIpcContract("test/status", {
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
