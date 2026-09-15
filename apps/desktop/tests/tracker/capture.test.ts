import { assert, describe, it } from "@effect/vitest";
import { Context, Deferred, Effect, Exit, Fiber, Layer, Scope } from "effect";
import { expect, vi } from "vite-plus/test";

import { TrackerCapture } from "../../src/tracker/capture.ts";
import { ScreenpipeSession } from "../../src/tracker/screenpipe/session.ts";
import {
  TrackerStateStore,
  TrackerStateStoreError,
} from "../../src/tracker/state-store.ts";
import type { TrackerStoredState } from "../../src/tracker/state-store.ts";
import { testAuthorization } from "./test-fixtures/authorization.ts";

const session = {
  getActivitySummary: () => Effect.succeed({ apps: [{ name: "Calendar" }] }),
  waitForExit: Effect.never,
};

const makeHarness = async (
  initial?: TrackerStoredState,
  verify?: Parameters<typeof testAuthorization>[1]
) => {
  let stored = initial;
  let starts = 0;
  let stops = 0;
  const scope = Scope.makeUnsafe();
  const capture = await Effect.runPromise(
    TrackerCapture.layer({
      recoveryAttempts: 0,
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
    })
      .pipe(
        Layer.provide(
          Layer.succeed(TrackerStateStore, {
            load: Effect.sync(() => stored ?? null),
            save: (state) =>
              Effect.sync(() => {
                stored = state;
              }),
          })
        )
      )
      .pipe(
        Layer.provide(testAuthorization(initial?.authorization, verify)),
        Layer.build,
        Effect.map((context) => Context.get(context, TrackerCapture))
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
  it("keeps capture preference separate from authorization and collector status", async () => {
    const harness = await makeHarness();
    try {
      assert.deepStrictEqual(
        await Effect.runPromise(harness.capture.getStatus),
        {
          capturePreference: "paused",
          authorization: "signedOut",
          collector: "stopped",
          historyAvailability: "unauthorized",
        }
      );

      assert.deepStrictEqual(
        await Effect.runPromise(
          harness.capture.setCapturePreference("enabled")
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
        harness.capture.updateAuthorization(
          {
            state: "authorized",
            userId: "user-1",
            expiresAt: "2099-01-01T00:00:00.000Z",
          },
          "test-credential"
        )
      );
      assert.deepStrictEqual(status, {
        capturePreference: "enabled",
        authorization: "authorized",
        collector: "running",
        historyAvailability: "available",
      });
      assert.strictEqual(harness.starts(), 1);

      await Effect.runPromise(
        harness.capture.updateAuthorization({ state: "signedOut" })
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
    const capture = await Effect.runPromise(
      TrackerCapture.layer({
        recoveryAttempts: 0,
        makeSession: () =>
          Layer.succeed(ScreenpipeSession, {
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
            Layer.succeed(TrackerStateStore, {
              load: Effect.succeed<TrackerStoredState>({
                capturePreference: "enabled",
                authorization: {
                  state: "authorized",
                  userId: "user-1",
                  expiresAt: "2099-01-01T00:00:00.000Z",
                },
              }),
              save: () => Effect.void,
            })
          )
        )
        .pipe(
          Layer.provide(
            testAuthorization({
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00Z",
            })
          ),
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCapture))
        )
        .pipe(Effect.provideService(Scope.Scope, scope))
    );
    try {
      const query = Effect.runFork(capture.getActivitySummary({}));
      await Effect.runPromise(Deferred.await(queryStarted));
      await Effect.runPromise(
        capture.updateAuthorization({ state: "signedOut" })
      );
      await vi.waitFor(() => {
        assert.strictEqual(queryCancelled.mock.calls.length, 1);
      });
      await Effect.runPromise(Fiber.await(query));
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
    let stored: TrackerStoredState | undefined = {
      capturePreference: "enabled",
      authorization: {
        state: "authorized",
        userId: "user-1",
        expiresAt: "2099-01-01T00:00:00.000Z",
      },
    };
    const capture = await Effect.runPromise(
      TrackerCapture.layer({
        recoveryAttempts: 0,
        makeSession: () => {
          starts += 1;
          return starts === 1
            ? Layer.succeed(ScreenpipeSession, {
                ...session,
                waitForExit: Deferred.await(exited).pipe(Effect.asVoid),
              })
            : Layer.succeed(ScreenpipeSession, session);
        },
      })
        .pipe(
          Layer.provide(
            Layer.succeed(TrackerStateStore, {
              load: Effect.sync(() => stored ?? null),
              save: (state) =>
                Effect.sync(() => {
                  stored = state;
                }),
            })
          )
        )
        .pipe(
          Layer.provide(
            testAuthorization({
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00Z",
            })
          ),
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCapture))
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
      const retried = await Effect.runPromise(capture.retryCollector);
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
      authorization: {
        state: "authorized",
        userId: "user-1",
        expiresAt: "2099-01-01T00:00:00.000Z",
      },
    });
    try {
      const status = await Effect.runPromise(harness.capture.getStatus);
      assert.strictEqual(status.historyAvailability, "unavailableWhilePaused");
      await expect(
        Effect.runPromise(harness.capture.getActivitySummary({}))
      ).rejects.toMatchObject({
        _tag: "desktop/TrackerError",
        reason: "historyUnavailableWhilePaused",
      });
    } finally {
      await harness.close();
    }
  });

  it("stops capture when persisted authorization expires", async () => {
    const harness = await makeHarness({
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

describe("tracker shutdown invariants", () => {
  it("stops capture even when sign-out cannot be persisted", async () => {
    const scope = Scope.makeUnsafe();
    let stops = 0;
    const capture = await Effect.runPromise(
      TrackerCapture.layer({
        makeSession: () =>
          Layer.effect(
            ScreenpipeSession,
            Effect.gen(function* () {
              yield* Effect.addFinalizer(() =>
                Effect.sync(() => {
                  stops += 1;
                })
              );
              return session;
            })
          ),
      })
        .pipe(
          Layer.provide(
            Layer.succeed(TrackerStateStore, {
              load: Effect.succeed<TrackerStoredState>({
                capturePreference: "enabled",
                authorization: {
                  state: "authorized",
                  userId: "user-1",
                  expiresAt: "2099-01-01T00:00:00Z",
                },
              }),
              save: (state) =>
                state.authorization.state === "authorized"
                  ? Effect.void
                  : Effect.fail(
                      new TrackerStateStoreError({
                        cause: new Error("disk full"),
                      })
                    ),
            })
          )
        )
        .pipe(
          Layer.provide(
            testAuthorization({
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00Z",
            })
          ),
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCapture))
        )
        .pipe(Effect.provideService(Scope.Scope, scope))
    );
    try {
      const exit = await Effect.runPromiseExit(
        capture.updateAuthorization({ state: "signedOut" })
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
        harness.capture.updateAuthorization({
          state: "authorized",
          userId: "user-1",
          expiresAt: "2099-01-01T00:00:00Z",
        })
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
      TrackerCapture.layer({
        recoveryAttempts: 2,
        recoveryDelay: 1,
        makeSession: () => {
          starts += 1;
          return Layer.effect(
            ScreenpipeSession,
            Effect.fail(new Error("collector failed"))
          );
        },
      })
        .pipe(
          Layer.provide(
            Layer.succeed(TrackerStateStore, {
              load: Effect.succeed<TrackerStoredState>({
                capturePreference: "enabled",
                authorization: {
                  state: "authorized",
                  userId: "user-1",
                  expiresAt: "2099-01-01T00:00:00Z",
                },
              }),
              save: () => Effect.void,
            })
          )
        )
        .pipe(
          Layer.provide(
            testAuthorization({
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00Z",
            })
          ),
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCapture))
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

describe("authorization-aware power events", () => {
  it("shares verification without letting an old resume undo sleep or lock", async () => {
    const started = Deferred.makeUnsafe<boolean>();
    const verified = Deferred.makeUnsafe<boolean>();
    let delayed = false;
    let requests = 0;
    const authorization = {
      state: "authorized",
      userId: "user-1",
      expiresAt: "2099-01-01T00:00:00Z",
    } as const;
    const harness = await makeHarness(
      { capturePreference: "enabled", authorization },
      () =>
        Effect.gen(function* () {
          requests += 1;
          if (delayed) {
            yield* Deferred.succeed(started, true);
            yield* Deferred.await(verified);
          }
          return authorization;
        })
    );
    try {
      await Effect.runPromise(harness.capture.handlePowerEvent("lock-screen"));
      delayed = true;
      const unlock = Effect.runFork(
        harness.capture.handlePowerEvent("unlock-screen")
      );
      await Effect.runPromise(Deferred.await(started));
      const resume = Effect.runFork(harness.capture.handlePowerEvent("resume"));
      await Effect.runPromise(harness.capture.handlePowerEvent("lock-screen"));
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      delayed = false;
      await Effect.runPromise(Deferred.succeed(verified, true));
      await Effect.runPromise(Fiber.join(unlock));
      await Effect.runPromise(Fiber.join(resume));
      assert.strictEqual(requests, 2);
      assert.strictEqual(harness.starts(), 1);
      await Effect.runPromise(
        harness.capture.handlePowerEvent("unlock-screen")
      );
      assert.strictEqual(harness.starts(), 1);
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      assert.strictEqual(harness.starts(), 2);
    } finally {
      await harness.close();
    }
  });

  it("signs out while verification is pending and ignores its late success", async () => {
    const started = Deferred.makeUnsafe<boolean>();
    const verified = Deferred.makeUnsafe<boolean>();
    let delayed = false;
    const authorization = {
      state: "authorized",
      userId: "user-1",
      expiresAt: "2099-01-01T00:00:00Z",
    } as const;
    const harness = await makeHarness(
      { capturePreference: "enabled", authorization },
      () =>
        Effect.gen(function* () {
          if (delayed) {
            yield* Deferred.succeed(started, true);
            yield* Deferred.await(verified);
          }
          return authorization;
        })
    );
    try {
      await Effect.runPromise(harness.capture.handlePowerEvent("lock-screen"));
      delayed = true;
      const unlock = Effect.runFork(
        harness.capture.handlePowerEvent("unlock-screen")
      );
      await Effect.runPromise(Deferred.await(started));
      const status = await Effect.runPromise(
        harness.capture.updateAuthorization({ state: "signedOut" })
      );
      assert.strictEqual(status.authorization, "signedOut");
      await Effect.runPromise(Deferred.succeed(verified, true));
      await Effect.runPromise(Fiber.join(unlock));
      const finalStatus = await Effect.runPromise(harness.capture.getStatus);
      assert.strictEqual(finalStatus.authorization, "signedOut");
      assert.strictEqual(harness.starts(), 1);
    } finally {
      await harness.close();
    }
  });
});
