import { assert, describe, it } from "@effect/vitest";
import { Context, Deferred, Effect, Exit, Fiber, Layer, Scope } from "effect";
import { expect, vi } from "vite-plus/test";

import { TrackerCoordinator, TrackerError } from "./coordinator.ts";
import {
  TrackerPreferenceStore,
  TrackerPreferenceStoreError,
} from "./preference-store.ts";
import type { TrackerPreferences } from "./preference-store.ts";

const session = {
  getActivitySummary: () => Effect.succeed({ apps: [{ name: "Calendar" }] }),
  waitForExit: Effect.never,
};

const makeHarness = async (initial?: TrackerPreferences) => {
  let stored: TrackerPreferences | undefined =
    initial === undefined
      ? undefined
      : { capturePreference: initial.capturePreference };

  let starts = 0;
  let stops = 0;
  const scope = Scope.makeUnsafe();

  const capture = await Effect.runPromise(
    TrackerCoordinator.layer({
      recoveryAttempts: 0,
      acquireSession: Effect.gen(function* () {
        starts += 1;
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            stops += 1;
          })
        );

        return session;
      }),
    })
      .pipe(
        Layer.provide(
          Layer.succeed(TrackerPreferenceStore, {
            load: Effect.sync(() => stored ?? null),
            save: (state) =>
              Effect.sync(() => {
                stored = state;
              }),
          })
        )
      )
      .pipe(
        Layer.build,
        Effect.map((context) => Context.get(context, TrackerCoordinator))
      )
      .pipe(Effect.provideService(Scope.Scope, scope))
  );

  return {
    capture,
    starts: () => starts,
    stops: () => stops,
    stored: () => stored,
    close: async () => {
      await Effect.runPromise(
        capture.shutdown.pipe(Effect.ensuring(Scope.close(scope, Exit.void)))
      );
    },
  };
};

describe("tracker capability", () => {
  it("starts and pauses local capture without an account session", async () => {
    const harness = await makeHarness();

    try {
      const initialStatus = await Effect.runPromise(harness.capture.getStatus);
      assert.strictEqual(initialStatus.collector, "stopped");

      const enabled = await Effect.runPromise(
        harness.capture.setCapturePreference("enabled")
      );

      assert.deepStrictEqual(enabled, {
        capturePreference: "enabled",
        collector: "running",
        historyAvailability: "available",
      });
      assert.deepStrictEqual(
        await Effect.runPromise(harness.capture.getActivitySummary()),
        { apps: [{ name: "Calendar" }] }
      );
      assert.strictEqual(harness.starts(), 1);
      await Effect.runPromise(harness.capture.setCapturePreference("paused"));
      assert.strictEqual(harness.stops(), 1);
      assert.deepStrictEqual(harness.stored(), { capturePreference: "paused" });
    } finally {
      await harness.close();
    }
  });

  it("cancels outstanding history queries when capture is paused", async () => {
    const queryStarted = Deferred.makeUnsafe<boolean>();
    const queryCancelled = vi.fn<() => void>();
    const scope = Scope.makeUnsafe();

    const capture = await Effect.runPromise(
      TrackerCoordinator.layer({
        recoveryAttempts: 0,
        acquireSession: Effect.succeed({
          ...session,
          getActivitySummary: () =>
            Deferred.succeed(queryStarted, true).pipe(
              Effect.andThen(Effect.never),
              Effect.ensuring(Effect.sync(queryCancelled))
            ),
        }),
      })
        .pipe(
          Layer.provide(
            Layer.succeed(TrackerPreferenceStore, {
              load: Effect.succeed<TrackerPreferences>({
                capturePreference: "enabled",
              }),
              save: () => Effect.void,
            })
          )
        )
        .pipe(
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCoordinator))
        )
        .pipe(Effect.provideService(Scope.Scope, scope))
    );

    try {
      const query = Effect.runFork(capture.getActivitySummary({}));
      await Effect.runPromise(Deferred.await(queryStarted));
      await Effect.runPromise(capture.setCapturePreference("paused"));
      await vi.waitFor(() => {
        assert.strictEqual(queryCancelled.mock.calls.length, 1);
      });

      const result = await Effect.runPromise(Fiber.await(query));
      assert.strictEqual(result._tag, "Failure");
      await expect(Effect.runPromise(result)).rejects.toMatchObject({
        reason: "queryCancelled",
      });
    } finally {
      await Effect.runPromise(
        capture.shutdown.pipe(Effect.ensuring(Scope.close(scope, Exit.void)))
      );
    }
  });

  it("preserves enabled preference across collector failure and manual retry", async () => {
    const exited = Deferred.makeUnsafe<boolean>();
    let starts = 0;
    const scope = Scope.makeUnsafe();

    let stored: TrackerPreferences | undefined = {
      capturePreference: "enabled",
    };

    const capture = await Effect.runPromise(
      TrackerCoordinator.layer({
        recoveryAttempts: 0,
        acquireSession: Effect.suspend(() => {
          starts += 1;

          return starts === 1
            ? Effect.succeed({
                ...session,
                waitForExit: Deferred.await(exited).pipe(Effect.asVoid),
              })
            : Effect.succeed(session);
        }),
      })
        .pipe(
          Layer.provide(
            Layer.succeed(TrackerPreferenceStore, {
              load: Effect.sync(() => stored ?? null),
              save: (state) =>
                Effect.sync(() => {
                  stored = state;
                }),
            })
          )
        )
        .pipe(
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCoordinator))
        )
        .pipe(Effect.provideService(Scope.Scope, scope))
    );

    try {
      await Effect.runPromise(Deferred.succeed(exited, true));
      await vi.waitFor(async () => {
        const status = await Effect.runPromise(capture.getStatus);
        assert.strictEqual(status.collector, "failed");
      });
      assert.strictEqual(stored?.capturePreference, "enabled");

      const retried = await Effect.runPromise(capture.retryCapture);
      assert.strictEqual(retried.collector, "running");
      assert.strictEqual(starts, 2);
    } finally {
      await Effect.runPromise(
        capture.shutdown.pipe(Effect.ensuring(Scope.close(scope, Exit.void)))
      );
    }
  });

  it("states the paused history limitation explicitly", async () => {
    const harness = await makeHarness({
      capturePreference: "paused",
    });

    try {
      const status = await Effect.runPromise(harness.capture.getStatus);
      assert.strictEqual(status.historyAvailability, "unavailableWhilePaused");

      const error = await Effect.runPromise(
        harness.capture.getActivitySummary({}).pipe(Effect.flip)
      );

      assert.instanceOf(error, TrackerError);
      assert.strictEqual(error.reason, "historyUnavailableWhilePaused");
    } finally {
      await harness.close();
    }
  });
});

describe("tracker shutdown invariants", () => {
  it("stops capture even when pausing cannot be persisted", async () => {
    const scope = Scope.makeUnsafe();
    let stops = 0;

    const capture = await Effect.runPromise(
      TrackerCoordinator.layer({
        acquireSession: Effect.gen(function* () {
          yield* Effect.addFinalizer(() =>
            Effect.sync(() => {
              stops += 1;
            })
          );

          return session;
        }),
      })
        .pipe(
          Layer.provide(
            Layer.succeed(TrackerPreferenceStore, {
              load: Effect.succeed<TrackerPreferences>({
                capturePreference: "enabled",
              }),
              save: (state) =>
                state.capturePreference === "enabled"
                  ? Effect.void
                  : Effect.fail(
                      new TrackerPreferenceStoreError({
                        cause: new Error("disk full"),
                      })
                    ),
            })
          )
        )
        .pipe(
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCoordinator))
        )
        .pipe(Effect.provideService(Scope.Scope, scope))
    );

    try {
      const exit = await Effect.runPromiseExit(
        capture.setCapturePreference("paused")
      );

      assert.strictEqual(exit._tag, "Failure");
      assert.strictEqual(stops, 1);
      const status = await Effect.runPromise(capture.getStatus);
      assert.strictEqual(status.collector, "stopped");
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
    }
  });

  it("rejects attempts to restart capture after shutdown", async () => {
    const harness = await makeHarness();

    try {
      await Effect.runPromise(harness.capture.shutdown);

      const exit = await Effect.runPromiseExit(
        harness.capture.setCapturePreference("enabled")
      );

      assert.strictEqual(exit._tag, "Failure");
      assert.strictEqual(harness.starts(), 0);
    } finally {
      await harness.close();
    }
  });
});

describe("capture recovery", () => {
  it("bounds automatic recovery and cancels it on shutdown", async () => {
    const scope = Scope.makeUnsafe();
    let starts = 0;

    const capture = await Effect.runPromise(
      TrackerCoordinator.layer({
        recoveryAttempts: 2,
        recoveryDelay: 1,
        acquireSession: Effect.suspend(() => {
          starts += 1;

          return Effect.fail(new Error("collector failed"));
        }),
      })
        .pipe(
          Layer.provide(
            Layer.succeed(TrackerPreferenceStore, {
              load: Effect.succeed<TrackerPreferences>({
                capturePreference: "enabled",
              }),
              save: () => Effect.void,
            })
          )
        )
        .pipe(
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCoordinator))
        )
        .pipe(Effect.provideService(Scope.Scope, scope))
    );

    try {
      await vi.waitFor(() => {
        assert.strictEqual(starts, 3);
      });
      const status = await Effect.runPromise(capture.getStatus);
      assert.strictEqual(status.collector, "failed");
      await Effect.runPromise(capture.shutdown);
      await Effect.runPromise(Effect.sleep("10 millis"));
      assert.strictEqual(starts, 3);
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
    }
  });
});

describe("local capture power events", () => {
  it("restores enabled capture on startup and waits for both wake and unlock", async () => {
    const harness = await makeHarness({ capturePreference: "enabled" });

    try {
      assert.strictEqual(harness.starts(), 1);
      await Effect.runPromise(harness.capture.handlePowerEvent("lock-screen"));
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      assert.strictEqual(harness.stops(), 1);
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      assert.strictEqual(harness.starts(), 1);
      await Effect.runPromise(
        harness.capture.handlePowerEvent("unlock-screen")
      );
      assert.strictEqual(harness.starts(), 2);
      await Effect.runPromise(harness.capture.setCapturePreference("paused"));
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      assert.strictEqual(harness.starts(), 2);
    } finally {
      await harness.close();
    }
  });
});
