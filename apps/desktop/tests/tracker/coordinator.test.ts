import { assert, describe, it } from "@effect/vitest";
import type { ScreenObservationAuthorization } from "@recount/interface/platform";
import { Context, Deferred, Effect, Exit, Fiber, Layer, Scope } from "effect";
import { expect, vi } from "vite-plus/test";

import {
  TrackerCoordinator,
  TrackerError,
} from "../../src/tracker/coordinator.ts";
import { TrackerCredentials } from "../../src/tracker/credentials.ts";
import {
  TrackerPreferenceStore,
  TrackerPreferenceStoreError,
} from "../../src/tracker/preference-store.ts";
import type { TrackerPreferences } from "../../src/tracker/preference-store.ts";
import { testAuthorization } from "./test-fixtures/authorization.ts";

const session = {
  getActivitySummary: () => Effect.succeed({ apps: [{ name: "Calendar" }] }),
  waitForExit: Effect.never,
};

const makeHarness = async (
  initial?: TrackerPreferences & {
    authorization: ScreenObservationAuthorization;
  },
  verify?: Parameters<typeof testAuthorization>[1]
) => {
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
        Layer.provide(testAuthorization(initial?.authorization, verify)),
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
          Layer.provide(
            testAuthorization({
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00Z",
            })
          ),
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCoordinator))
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
          Layer.provide(
            testAuthorization({
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00Z",
            })
          ),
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

      const error = await Effect.runPromise(
        harness.capture.getActivitySummary({}).pipe(Effect.flip)
      );

      assert.instanceOf(error, TrackerError);
      assert.strictEqual(error.reason, "historyUnavailableWhilePaused");
    } finally {
      await harness.close();
    }
  });

  it("stops capture when verified authorization expires", async () => {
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
      });
    } finally {
      await harness.close();
    }
  });
});

describe("tracker shutdown invariants", () => {
  it.live(
    "stops before deleting credentials even when deletion fails, without persisting authority",
    () =>
      Effect.gen(function* () {
        const events: Array<string> = [];

        const capture = yield* TrackerCoordinator.layer({
          acquireSession: Effect.gen(function* () {
            yield* Effect.addFinalizer(() =>
              Effect.sync(() => {
                events.push("stop");
              })
            );

            return session;
          }),
        }).pipe(
          Layer.provide(
            Layer.succeed(TrackerPreferenceStore, {
              load: Effect.succeed<TrackerPreferences>({
                capturePreference: "enabled",
              }),
              save: () =>
                Effect.die("Authorization must not write preferences"),
            })
          ),
          Layer.provide(
            Layer.succeed(TrackerCredentials, {
              load: Effect.succeed("credential"),
              verify: () =>
                Effect.succeed({
                  state: "authorized",
                  userId: "user-1",
                  expiresAt: "2099-01-01T00:00:00Z",
                }),
              save: (credential) =>
                Effect.gen(function* () {
                  assert.strictEqual(credential, null);
                  events.push("delete credential");

                  return yield* Effect.fail(new Error("disk unavailable"));
                }),
            })
          ),
          Layer.build,
          Effect.map((context) => Context.get(context, TrackerCoordinator))
        );

        assert.strictEqual((yield* capture.getStatus).collector, "running");

        const exit = yield* Effect.exit(
          capture.updateAuthorization({ state: "signedOut" })
        );

        assert.strictEqual(exit._tag, "Failure");
        assert.deepStrictEqual(events, ["stop", "delete credential"]);
        assert.deepStrictEqual(yield* capture.getStatus, {
          capturePreference: "enabled",
          authorization: "signedOut",
          collector: "stopped",
          historyAvailability: "unauthorized",
        });
      }).pipe(Effect.scoped)
  );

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
          Layer.provide(
            testAuthorization({
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00Z",
            })
          ),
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
          Layer.provide(
            testAuthorization({
              state: "authorized",
              userId: "user-1",
              expiresAt: "2099-01-01T00:00:00Z",
            })
          ),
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

describe("authorization-aware power events", () => {
  it("requires a new verification when an in-flight check predates suspension", async () => {
    const oldStarted = Deferred.makeUnsafe<boolean>();
    const releaseOld = Deferred.makeUnsafe<boolean>();
    const freshStarted = Deferred.makeUnsafe<boolean>();
    const releaseFresh = Deferred.makeUnsafe<boolean>();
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

          if (requests === 2) {
            yield* Deferred.succeed(oldStarted, true);
            yield* Deferred.await(releaseOld);
          }

          if (requests === 3) {
            yield* Deferred.succeed(freshStarted, true);
            yield* Deferred.await(releaseFresh);
          }

          return authorization;
        })
    );

    try {
      const pending = Effect.runFork(
        harness.capture.updateAuthorization(authorization, "test-credential")
      );

      await Effect.runPromise(Deferred.await(oldStarted));
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      const resume = Effect.runFork(harness.capture.handlePowerEvent("resume"));
      await Effect.runPromise(Deferred.succeed(releaseOld, true));
      await Effect.runPromise(Deferred.await(freshStarted));
      assert.strictEqual(harness.starts(), 1);
      const status = await Effect.runPromise(harness.capture.getStatus);
      assert.strictEqual(status.collector, "stopped");
      await Effect.runPromise(Deferred.succeed(releaseFresh, true));
      await Effect.runPromise(Fiber.join(pending));
      await Effect.runPromise(Fiber.join(resume));
      assert.strictEqual(requests, 3);
      assert.strictEqual(harness.starts(), 2);
    } finally {
      await harness.close();
    }
  });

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
