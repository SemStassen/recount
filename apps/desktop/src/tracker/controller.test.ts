import { assert, describe, it } from "@effect/vitest";
import { Deferred, Effect, Exit, Fiber, Layer, Scope } from "effect";
import { expect, vi } from "vite-plus/test";

import { ScreenpipeSession } from "../screen-observation/screenpipe/session.ts";
import { createTrackerController } from "./controller.ts";
import type { TrackerStoredState } from "./controller.ts";

const session = {
  getActivitySummary: () => Effect.succeed({ apps: [{ name: "Calendar" }] }),
  waitForExit: Effect.never,
};

const makeHarness = (initial?: TrackerStoredState) => {
  let stored = initial;
  let starts = 0;
  let stops = 0;
  const scope = Scope.makeUnsafe();
  const controller = Effect.runSync(
    createTrackerController({
      load: Effect.sync(() => stored),
      save: (state) =>
        Effect.sync(() => {
          stored = state;
        }),
      makeSession: () =>
        Layer.effect(
          ScreenpipeSession,
          Effect.gen(function* () {
            starts += 1;
            yield* Effect.addFinalizer(() =>
              Effect.sync(() => {
                stops += 1;
              })
            );
            return session;
          })
        ),
    }).pipe(Effect.provideService(Scope.Scope, scope))
  );

  return {
    controller,
    starts: () => starts,
    stops: () => stops,
    stored: () => stored,
    close: async () => {
      await Effect.runPromise(
        controller.shutdown.pipe(Effect.ensuring(Scope.close(scope, Exit.void)))
      );
    },
  };
};

describe("tracker capability", () => {
  it("keeps capture preference separate from authorization and collector status", async () => {
    const harness = makeHarness();
    try {
      assert.deepStrictEqual(
        await Effect.runPromise(harness.controller.getStatus),
        {
          capturePreference: "paused",
          authorization: "signedOut",
          collector: "stopped",
          historyAvailability: "unauthorized",
        }
      );

      assert.deepStrictEqual(
        await Effect.runPromise(
          harness.controller.setCapturePreference("enabled")
        ),
        {
          capturePreference: "enabled",
          authorization: "signedOut",
          collector: "stopped",
          historyAvailability: "unauthorized",
        }
      );
      assert.strictEqual(harness.starts(), 0);
      assert.deepStrictEqual(harness.stored(), {
        capturePreference: "enabled",
        authorization: { state: "signedOut" },
      });

      const status = await Effect.runPromise(
        harness.controller.updateAuthorization({
          state: "authorized",
          userId: "user-1",
          expiresAt: "2099-01-01T00:00:00.000Z",
        })
      );
      assert.deepStrictEqual(status, {
        capturePreference: "enabled",
        authorization: "authorized",
        collector: "running",
        historyAvailability: "available",
      });
      assert.strictEqual(harness.starts(), 1);

      await Effect.runPromise(
        harness.controller.updateAuthorization({ state: "signedOut" })
      );
      assert.strictEqual(harness.stops(), 1);
      assert.deepStrictEqual(harness.stored(), {
        capturePreference: "enabled",
        authorization: { state: "signedOut" },
      });
    } finally {
      await harness.close();
    }
  });

  it("cancels outstanding history queries when authorization is revoked", async () => {
    const queryStarted = Deferred.makeUnsafe<boolean>();
    const queryCancelled = vi.fn<() => void>();
    const scope = Scope.makeUnsafe();
    const controller = Effect.runSync(
      createTrackerController({
        load: Effect.succeed({
          capturePreference: "enabled",
          authorization: {
            state: "authorized",
            userId: "user-1",
            expiresAt: "2099-01-01T00:00:00.000Z",
          },
        }),
        save: () => Effect.void,
        makeSession: () =>
          Layer.succeed(ScreenpipeSession, {
            ...session,
            getActivitySummary: () =>
              Deferred.succeed(queryStarted, true).pipe(
                Effect.andThen(Effect.never),
                Effect.ensuring(Effect.sync(queryCancelled))
              ),
          }),
      }).pipe(Effect.provideService(Scope.Scope, scope))
    );
    try {
      const query = Effect.runFork(controller.getActivitySummary({}));
      await Effect.runPromise(Deferred.await(queryStarted));
      await Effect.runPromise(
        controller.updateAuthorization({ state: "signedOut" })
      );
      await vi.waitFor(() => {
        assert.strictEqual(queryCancelled.mock.calls.length, 1);
      });
      await Effect.runPromise(Fiber.await(query));
    } finally {
      await Effect.runPromise(
        controller.shutdown.pipe(Effect.ensuring(Scope.close(scope, Exit.void)))
      );
    }
  });

  it("preserves enabled preference across collector failure and manual retry", async () => {
    const exited = Deferred.makeUnsafe<boolean>();
    let starts = 0;
    const scope = Scope.makeUnsafe();
    let stored: TrackerStoredState | undefined = {
      capturePreference: "enabled",
      authorization: {
        state: "authorized",
        userId: "user-1",
        expiresAt: "2099-01-01T00:00:00.000Z",
      },
    };
    const controller = Effect.runSync(
      createTrackerController({
        load: Effect.sync(() => stored),
        save: (state) =>
          Effect.sync(() => {
            stored = state;
          }),
        makeSession: () => {
          starts += 1;
          return starts === 1
            ? Layer.succeed(ScreenpipeSession, {
                ...session,
                waitForExit: Deferred.await(exited).pipe(Effect.asVoid),
              })
            : Layer.succeed(ScreenpipeSession, session);
        },
      }).pipe(Effect.provideService(Scope.Scope, scope))
    );
    try {
      await Effect.runPromise(Deferred.succeed(exited, true));
      await vi.waitFor(async () => {
        const status = await Effect.runPromise(controller.getStatus);
        assert.strictEqual(status.collector, "failed");
      });
      assert.strictEqual(stored?.capturePreference, "enabled");
      const retried = await Effect.runPromise(controller.retryCollector);
      assert.strictEqual(retried.collector, "running");
      assert.strictEqual(starts, 2);
    } finally {
      await Effect.runPromise(
        controller.shutdown.pipe(Effect.ensuring(Scope.close(scope, Exit.void)))
      );
    }
  });

  it("states the paused history limitation explicitly", async () => {
    const harness = makeHarness({
      capturePreference: "paused",
      authorization: {
        state: "authorized",
        userId: "user-1",
        expiresAt: "2099-01-01T00:00:00.000Z",
      },
    });
    try {
      const status = await Effect.runPromise(harness.controller.getStatus);
      assert.strictEqual(status.historyAvailability, "unavailableWhilePaused");
      await expect(
        Effect.runPromise(harness.controller.getActivitySummary({}))
      ).rejects.toMatchObject({
        _tag: "desktop/TrackerError",
        reason: "historyUnavailableWhilePaused",
      });
    } finally {
      await harness.close();
    }
  });

  it("stops capture when persisted authorization expires", async () => {
    const harness = makeHarness({
      capturePreference: "enabled",
      authorization: {
        state: "authorized",
        userId: "user-1",
        expiresAt: new Date(Date.now() + 30).toISOString(),
      },
    });
    try {
      assert.strictEqual(harness.starts(), 1);
      await vi.waitFor(() => {
        assert.strictEqual(harness.stops(), 1);
      });
      assert.deepStrictEqual(harness.stored(), {
        capturePreference: "enabled",
        authorization: { state: "signedOut" },
      });
    } finally {
      await harness.close();
    }
  });
});
