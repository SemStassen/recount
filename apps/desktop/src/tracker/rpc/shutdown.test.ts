import { assert, describe, it } from "@effect/vitest";
import { Deferred, Effect, Exit, Fiber } from "effect";

import { RpcShutdown } from "./shutdown.ts";

describe("RPC shutdown response lifetime", () => {
  it.effect("does not exit when an unrelated response is buffered", () =>
    Effect.gen(function* () {
      const shutdown = yield* RpcShutdown;
      const requested = yield* Deferred.make<boolean>();
      const releaseResponse = yield* Deferred.make<boolean>();

      const delayedResponse = yield* shutdown
        .withResponse(
          shutdown.request.pipe(
            Effect.andThen(Deferred.succeed(requested, true)),
            Effect.andThen(Deferred.await(releaseResponse))
          )
        )
        .pipe(Effect.forkScoped);

      const exit = yield* shutdown.awaitRequested.pipe(Effect.forkScoped);

      yield* Deferred.await(requested);
      yield* shutdown.withResponse(Effect.void);
      yield* Effect.yieldNow;
      assert.strictEqual(exit.pollUnsafe(), undefined);

      yield* Deferred.succeed(releaseResponse, true);
      yield* Fiber.join(delayedResponse);
      yield* Fiber.join(exit);
    }).pipe(Effect.scoped, Effect.provide(RpcShutdown.layer))
  );

  it.effect("does not exit when buffering the shutdown response fails", () =>
    Effect.gen(function* () {
      const shutdown = yield* RpcShutdown;
      const exit = yield* shutdown.awaitRequested.pipe(Effect.forkScoped);

      const response = yield* shutdown
        .withResponse(
          shutdown.request.pipe(Effect.andThen(Effect.fail("buffering failed")))
        )
        .pipe(Effect.exit);

      assert.ok(Exit.isFailure(response));
      yield* shutdown.withResponse(Effect.void);
      yield* Effect.yieldNow;
      assert.strictEqual(exit.pollUnsafe(), undefined);

      yield* shutdown.withResponse(shutdown.request);
      yield* Fiber.join(exit);
    }).pipe(Effect.scoped, Effect.provide(RpcShutdown.layer))
  );

  it.effect("does not exit when the shutdown response is interrupted", () =>
    Effect.gen(function* () {
      const shutdown = yield* RpcShutdown;
      const requested = yield* Deferred.make<boolean>();

      const response = yield* shutdown
        .withResponse(
          shutdown.request.pipe(
            Effect.andThen(Deferred.succeed(requested, true)),
            Effect.andThen(Effect.never)
          )
        )
        .pipe(Effect.forkScoped);

      const exit = yield* shutdown.awaitRequested.pipe(Effect.forkScoped);

      yield* Deferred.await(requested);
      yield* Fiber.interrupt(response);
      yield* shutdown.withResponse(Effect.void);
      yield* Effect.yieldNow;
      assert.strictEqual(exit.pollUnsafe(), undefined);

      yield* shutdown.withResponse(shutdown.request);
      yield* Fiber.join(exit);
    }).pipe(Effect.scoped, Effect.provide(RpcShutdown.layer))
  );

  it.effect(
    "accepts repeated shutdown replies without waiting for another exit",
    () =>
      Effect.gen(function* () {
        const shutdown = yield* RpcShutdown;

        yield* shutdown.withResponse(shutdown.request);
        yield* shutdown.awaitRequested;
        yield* shutdown.withResponse(shutdown.request);
        yield* shutdown.awaitRequested;
      }).pipe(Effect.provide(RpcShutdown.layer))
  );

  it.effect(
    "waits for a successful reply when concurrent shutdown is cancelled",
    () =>
      Effect.gen(function* () {
        const shutdown = yield* RpcShutdown;
        const firstRequested = yield* Deferred.make<boolean>();
        const secondRequested = yield* Deferred.make<boolean>();
        const releaseResponse = yield* Deferred.make<boolean>();

        const first = yield* shutdown
          .withResponse(
            shutdown.request.pipe(
              Effect.andThen(Deferred.succeed(firstRequested, true)),
              Effect.andThen(Effect.never)
            )
          )
          .pipe(Effect.forkScoped);

        const second = yield* shutdown
          .withResponse(
            shutdown.request.pipe(
              Effect.andThen(Deferred.succeed(secondRequested, true)),
              Effect.andThen(Deferred.await(releaseResponse))
            )
          )
          .pipe(Effect.forkScoped);

        const exit = yield* shutdown.awaitRequested.pipe(Effect.forkScoped);

        yield* Deferred.await(firstRequested);
        yield* Deferred.await(secondRequested);
        yield* Fiber.interrupt(first);
        yield* shutdown.withResponse(Effect.void);
        yield* Effect.yieldNow;
        assert.strictEqual(exit.pollUnsafe(), undefined);

        yield* Deferred.succeed(releaseResponse, true);
        yield* Fiber.join(second);
        yield* Fiber.join(exit);
      }).pipe(Effect.scoped, Effect.provide(RpcShutdown.layer))
  );
});
