import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { UuidGenerator } from "./uuid-generator.ts";

const UUIDv7 = Schema.String.check(Schema.isUUID(7));

it.effect("generates fresh UUIDv7 values on each execution", () =>
  Effect.gen(function* () {
    const ids = yield* UuidGenerator;
    const first = yield* ids.next;
    const second = yield* ids.next;

    expect(UUIDv7.make(first)).toBe(first);
    expect(UUIDv7.make(second)).toBe(second);
    expect(second).not.toBe(first);
  })
);

it.effect("keeps concurrent generator overrides local to their execution", () =>
  Effect.gen(function* () {
    const next = UuidGenerator.use((ids) => ids.next);
    const first = "019a0000-0000-7000-8000-000000000001";
    const second = "019a0000-0000-7000-8000-000000000002";

    const generated = yield* Effect.all(
      [
        next.pipe(
          Effect.provideService(UuidGenerator, { next: Effect.succeed(first) })
        ),
        next.pipe(
          Effect.provideService(UuidGenerator, { next: Effect.succeed(second) })
        ),
      ],
      { concurrency: "unbounded" }
    );

    expect(generated).toStrictEqual([first, second]);
    expect(yield* next).not.toBe(first);
    expect(yield* next).not.toBe(second);
  })
);
