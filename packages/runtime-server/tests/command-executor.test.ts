import { assert, describe, it } from "@effect/vitest";
import { Database } from "@recount/db";
import { Effect, Layer, Ref, Result, Schema } from "effect";

import { makeCommandExecutor } from "../src/command-executor";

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

describe("makeCommandExecutor", () => {
  it.effect("decodes, authorizes, and runs in a transaction", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFixture();

      return yield* Effect.gen(function* () {
        const executeCommand = yield* makeCommandExecutor;
        const execution = executeCommand({
          schema: Command,
          payload: { value: 42 },
          authorizeRequest: (command) =>
            fixture.record(`authorize:${command.value}`),
          execute: (command) =>
            Effect.gen(function* () {
              assert.isTrue(yield* fixture.inTransaction);
              yield* fixture.record("run");
              return command.value;
            }),
        });

        assert.strictEqual(yield* execution, 42);
        assert.deepStrictEqual(yield* fixture.events, [
          "authorize:42",
          "transaction",
          "run",
        ]);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect("rejects malformed commands before authorization", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFixture();

      return yield* Effect.gen(function* () {
        const executeCommand = yield* makeCommandExecutor;
        const result = yield* executeCommand({
          schema: Command,
          /* oxlint-disable-next-line typescript/no-unsafe-type-assertion -- simulate an untyped external caller */
          payload: { value: "invalid" } as unknown as typeof Command.Encoded,
          authorizeRequest: () => fixture.record("authorize"),
          execute: () => Effect.void,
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
        const executeCommand = yield* makeCommandExecutor;
        const result = yield* executeCommand({
          schema: Command,
          payload: { value: 42 },
          authorizeRequest: () =>
            fixture
              .record("authorize")
              .pipe(Effect.andThen(Effect.fail("denied" as const))),
          execute: () => Effect.void,
        }).pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        assert.deepStrictEqual(yield* fixture.events, ["authorize"]);
      }).pipe(Effect.provide(fixture.layer));
    })
  );
});
