import { assert, describe, it } from "@effect/vitest";
import { Database } from "@recount/db";
import { Effect, Layer, Ref, Result, Schema } from "effect";

import { makeCommandHandler } from "../src/command-handler";

const Command = Schema.Struct({ value: Schema.Number });

const makeFixture = () =>
  Effect.gen(function* () {
    const events = yield* Ref.make<ReadonlyArray<string>>([]);
    const inTransaction = yield* Ref.make(false);
    const record = (event: string) =>
      Ref.update(events, (current) => [...current, event]);
    const database = Database.of({
      /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
      drizzle: undefined as never,
      /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
      pgPool: undefined as never,
      withTransaction: (effect) =>
        record("transaction").pipe(
          Effect.andThen(Ref.set(inTransaction, true)),
          Effect.andThen(effect),
          Effect.ensuring(Ref.set(inTransaction, false))
        ),
    });

    return {
      events: Ref.get(events),
      inTransaction: Ref.get(inTransaction),
      layer: Layer.succeed(Database, database),
      record,
    } as const;
  });

describe("makeCommandHandler", () => {
  it.effect("decodes, authorizes, and runs transactionally in order", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFixture();

      return yield* Effect.gen(function* () {
        const handle = yield* makeCommandHandler;
        const run = handle(
          Command,
          (command) => fixture.record(`authorize:${command.value}`),
          (command) =>
            Effect.gen(function* () {
              assert.isTrue(yield* fixture.inTransaction);
              yield* fixture.record(`authorize-transaction:${command.value}`);
            }),
          (command) =>
            Effect.gen(function* () {
              assert.isTrue(yield* fixture.inTransaction);
              yield* fixture.record("run");
              return command.value;
            })
        );

        assert.strictEqual(yield* run({ value: 42 }), 42);
        assert.deepStrictEqual(yield* fixture.events, [
          "authorize:42",
          "transaction",
          "authorize-transaction:42",
          "run",
        ]);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect("rejects malformed commands before authorization", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFixture();

      return yield* Effect.gen(function* () {
        const handle = yield* makeCommandHandler;
        const result = yield* handle(
          Command,
          () => fixture.record("authorize"),
          () => Effect.void,
          () => Effect.void
        )({
          value: "invalid",
        }).pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        assert.deepStrictEqual(yield* fixture.events, []);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect("does not enter a transaction when authorization fails", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFixture();

      return yield* Effect.gen(function* () {
        const handle = yield* makeCommandHandler;
        const result = yield* handle(
          Command,
          () =>
            fixture
              .record("authorize")
              .pipe(Effect.andThen(Effect.fail("denied" as const))),
          () => Effect.void,
          () => Effect.void
        )({
          value: 42,
        }).pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        assert.deepStrictEqual(yield* fixture.events, ["authorize"]);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect("can reject authorization inside the transaction", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFixture();

      return yield* Effect.gen(function* () {
        const handle = yield* makeCommandHandler;
        const result = yield* handle(
          Command,
          () => fixture.record("authorize"),
          () =>
            fixture
              .record("authorize-transaction")
              .pipe(Effect.andThen(Effect.fail("denied" as const))),
          () => fixture.record("run")
        )({ value: 42 }).pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        assert.deepStrictEqual(yield* fixture.events, [
          "authorize",
          "transaction",
          "authorize-transaction",
        ]);
      }).pipe(Effect.provide(fixture.layer));
    })
  );
});
