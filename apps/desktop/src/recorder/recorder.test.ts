import { describe, expect, it } from "@effect/vitest";
import {
  Cause,
  Context,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
  Scope,
} from "effect";
import { TestClock } from "effect/testing";
import { vi } from "vite-plus/test";

import { recordedActivityQuery } from "../../tests/fixtures/recorded-activity-query.ts";
import { emptyRecordedActivitySummary } from "../../tests/fixtures/recorded-activity-summary.ts";
import {
  CollectorSessionSource,
  CollectorFailure,
} from "./collector-session.ts";
import type {
  CaptureAccessMode,
  CaptureSession,
  CollectorSession,
} from "./collector-session.ts";
import { RecorderError } from "./errors.ts";
import { RecorderPreferenceStore } from "./preference-store.ts";
import { Recorder } from "./recorder.ts";

const session: CaptureSession & {
  getRecordedActivitySummary: (
    query: typeof recordedActivityQuery
  ) => Effect.Effect<typeof emptyRecordedActivitySummary>;
  getRecordedActivityEvidence: (query: {
    start: number;
    end: number;
  }) => Effect.Effect<{ start: number; end: number; observations: [] }>;
} = {
  getRecordedActivitySummary: (_query: typeof recordedActivityQuery) =>
    Effect.succeed(emptyRecordedActivitySummary),
  getRecordedActivityEvidence: (query: { start: number; end: number }) =>
    Effect.succeed({ ...query, observations: [] }),
  waitForFailure: Effect.never,
};

const captureSourceLayer = (
  acquire: (
    access: CaptureAccessMode
  ) => Effect.Effect<
    CaptureSession &
      Pick<
        typeof session,
        "getRecordedActivitySummary" | "getRecordedActivityEvidence"
      >,
    CollectorFailure,
    Scope.Scope
  >
) => {
  let history = session;

  return Layer.succeed(CollectorSessionSource, {
    open: Effect.succeed({
      getRecordedActivitySummary: (query) =>
        history.getRecordedActivitySummary(query),
      getRecordedActivityEvidence: (query) =>
        history.getRecordedActivityEvidence(query),
      acquireCapture: (access) =>
        acquire(access).pipe(
          Effect.tap((current) =>
            Effect.sync(() => {
              history = current;
            })
          )
        ),
      waitForFailure: Effect.never,
    } satisfies CollectorSession),
  });
};

type PreferenceStore = Context.Service.Shape<typeof RecorderPreferenceStore>;

type RecorderPreferences = Parameters<PreferenceStore["save"]>[0];

interface HarnessOptions {
  readonly acquireSession?: Effect.Effect<
    CaptureSession &
      Pick<
        typeof session,
        "getRecordedActivitySummary" | "getRecordedActivityEvidence"
      >,
    CollectorFailure,
    Scope.Scope
  >;
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
}

const makeHarness = async (
  initial?: RecorderPreferences,
  options: HarnessOptions = {}
) => {
  let stored: RecorderPreferences | undefined =
    initial === undefined
      ? undefined
      : { captureEnabled: initial.captureEnabled };

  let starts = 0;
  let stops = 0;
  const accessModes: Array<CaptureAccessMode> = [];
  const scope = Scope.makeUnsafe();

  const capture = await Effect.runPromise(
    Recorder.layer({
      recoveryAttempts: options.recoveryAttempts ?? 0,
      recoveryDelay: options.recoveryDelay ?? 1000,
    }).pipe(
      Layer.provide(
        captureSourceLayer((access) =>
          Effect.gen(function* () {
            accessModes.push(access);
            starts += 1;
            yield* Effect.addFinalizer(() =>
              Effect.sync(() => {
                stops += 1;
              })
            );

            return yield* options.acquireSession ?? Effect.succeed(session);
          })
        )
      ),
      Layer.provide(
        Layer.succeed(RecorderPreferenceStore, {
          load: Effect.sync(() => stored ?? null),
          save: (state) =>
            Effect.sync(() => {
              stored = state;
            }),
        })
      ),
      Layer.build,
      Effect.map((context) => Context.get(context, Recorder)),
      Effect.provideService(Scope.Scope, scope)
    )
  );

  const running = await Effect.runPromise(
    capture.run.pipe(Effect.forkIn(scope, { startImmediately: true }))
  );

  await vi.waitFor(async () => {
    const status = await Effect.runPromise(capture.getCaptureStatus);
    expect(status.historyAvailability).toBe("available");
  });

  const settled = async () =>
    await vi.waitFor(async () => {
      const status = await Effect.runPromise(capture.getCaptureStatus);
      expect(status.captureState).not.toBe("starting");

      return status;
    });

  if (initial?.captureEnabled === true) {
    await settled();
  }

  return {
    capture,
    running,
    settled,
    starts: () => starts,
    stops: () => stops,
    accessModes: () => [...accessModes],
    stored: () => stored,
    close: async () => {
      await Effect.runPromise(
        capture.shutdown.pipe(Effect.ensuring(Scope.close(scope, Exit.void)))
      );
    },
  };
};

describe("recorder capability", () => {
  it("starts and pauses local capture without an account session", async () => {
    const harness = await makeHarness();

    try {
      const initialStatus = await Effect.runPromise(
        harness.capture.getCaptureStatus
      );

      expect(initialStatus.captureState).toBe("stopped");

      await Effect.runPromise(harness.capture.setCaptureEnabled(true));
      const enabled = await harness.settled();

      expect(enabled).toStrictEqual({
        captureEnabled: true,
        captureState: "ready",
        historyAvailability: "available",
      });
      await expect(
        Effect.runPromise(
          harness.capture.getRecordedActivitySummary(recordedActivityQuery)
        )
      ).resolves.toStrictEqual(emptyRecordedActivitySummary);
      expect(harness.starts()).toBe(1);
      expect(harness.accessModes()).toStrictEqual(["request"]);
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      expect(harness.stops()).toBe(1);
      expect(harness.stored()).toStrictEqual({ captureEnabled: false });
    } finally {
      await harness.close();
    }
  });

  it("keeps history queries alive when capture is disabled and cancels them on shutdown", async () => {
    const queryStarted = Deferred.makeUnsafe<boolean>();
    const queryCancelled = vi.fn<() => void>();

    const harness = await makeHarness(
      { captureEnabled: true },
      {
        acquireSession: Effect.succeed({
          ...session,
          getRecordedActivitySummary: () =>
            Deferred.succeed(queryStarted, true).pipe(
              Effect.andThen(Effect.never),
              Effect.ensuring(Effect.sync(queryCancelled))
            ),
        }),
      }
    );

    const { capture } = harness;

    try {
      const query = Effect.runFork(
        capture.getRecordedActivitySummary(recordedActivityQuery)
      );

      await Effect.runPromise(Deferred.await(queryStarted));
      await Effect.runPromise(capture.setCaptureEnabled(false));
      expect(queryCancelled).not.toHaveBeenCalled();
      await Effect.runPromise(capture.shutdown);
      expect(queryCancelled).toHaveBeenCalledOnce();

      const result = await Effect.runPromise(Fiber.await(query));
      expect(result._tag).toBe("Failure");
      await expect(Effect.runPromise(result)).rejects.toMatchObject({
        reason: "queryCancelled",
      });
    } finally {
      await harness.close();
    }
  });

  it("preserves capture enablement across collector failure and manual retry", async () => {
    const exited = Deferred.makeUnsafe<boolean>();
    let acquisitions = 0;

    const harness = await makeHarness(
      { captureEnabled: true },
      {
        acquireSession: Effect.suspend(() => {
          acquisitions += 1;

          return Effect.succeed(
            acquisitions === 1
              ? {
                  ...session,
                  waitForFailure: Deferred.await(exited).pipe(
                    Effect.andThen(
                      Effect.fail(
                        new CollectorFailure({
                          reason: "processExited",
                          exitCode: 0,
                          cause: "Fixture exited",
                        })
                      )
                    )
                  ),
                }
              : session
          );
        }),
      }
    );

    const { capture } = harness;

    try {
      await Effect.runPromise(Deferred.succeed(exited, true));
      await vi.waitFor(async () => {
        const status = await Effect.runPromise(capture.getCaptureStatus);
        expect(status.captureState).toBe("failed");
      });
      expect(harness.stored()?.captureEnabled).toBe(true);

      await Effect.runPromise(capture.retryCapture);
      const retried = await harness.settled();
      expect(retried.captureState).toBe("ready");
      expect(harness.starts()).toBe(2);
      expect(harness.accessModes()).toStrictEqual(["check", "request"]);
    } finally {
      await harness.close();
    }
  });

  it("serves recorded history without enabling capture", async () => {
    const harness = await makeHarness({
      captureEnabled: false,
    });

    try {
      const status = await Effect.runPromise(harness.capture.getCaptureStatus);
      expect(status.historyAvailability).toBe("available");

      const retried = await Effect.runPromise(harness.capture.retryCapture);
      expect(retried).toStrictEqual(status);
      expect(harness.starts()).toBe(0);
      expect(harness.stored()).toStrictEqual({ captureEnabled: false });

      const history = await Effect.runPromise(
        harness.capture.getRecordedActivitySummary(recordedActivityQuery)
      );

      expect(history).toStrictEqual(emptyRecordedActivitySummary);
    } finally {
      await harness.close();
    }
  });
});

describe("recorder shutdown invariants", () => {
  it("rejects attempts to restart capture after shutdown", async () => {
    const harness = await makeHarness();

    try {
      await Effect.runPromise(harness.capture.shutdown);

      const error = await Effect.runPromise(
        harness.capture.setCaptureEnabled(true).pipe(Effect.flip)
      );

      expect(error).toBeInstanceOf(RecorderError);
      expect(error).toMatchObject({ reason: "shuttingDown" });
      expect(harness.starts()).toBe(0);
    } finally {
      await harness.close();
    }
  });
});

describe("capture recovery", () => {
  it.effect("bounds automatic recovery", () => {
    let starts = 0;
    const accessModes: Array<CaptureAccessMode> = [];

    const recorderLayer = Recorder.layer({
      recoveryAttempts: 2,
      recoveryDelay: 1000,
    }).pipe(
      Layer.provide(
        captureSourceLayer((access) =>
          Effect.suspend(() => {
            accessModes.push(access);
            starts += 1;

            return Effect.fail(
              new CollectorFailure({
                reason: "unavailable",
                cause: "collector failed",
              })
            );
          })
        )
      ),
      Layer.provide(
        Layer.succeed(RecorderPreferenceStore, {
          load: Effect.succeed({ captureEnabled: true }),
          save: () =>
            Effect.die(new Error("Recovery must not change capture intent")),
        })
      )
    );

    return Effect.gen(function* () {
      const capture = yield* Recorder;
      yield* capture.run.pipe(Effect.forkScoped);
      yield* capture.getCaptureStatus.pipe(
        Effect.repeat({
          until: (status) => status.historyAvailability === "available",
        })
      );
      yield* TestClock.adjust("0 millis");
      expect(starts).toBe(1);
      yield* TestClock.adjust("1 second");
      expect(starts).toBe(2);
      yield* TestClock.adjust("2 seconds");
      expect(starts).toBe(3);

      // Exceed the next possible retry delay without stopping the Recorder first.
      yield* TestClock.adjust("1 minute");
      expect(starts).toBe(3);
      expect(accessModes).toStrictEqual(["check", "check", "check"]);
      expect(yield* capture.getCaptureStatus).toStrictEqual({
        captureEnabled: true,
        captureState: "failed",
        historyAvailability: "available",
      });
    }).pipe(Effect.provide(recorderLayer));
  });
});

describe("local capture power events", () => {
  it("restores enabled capture on startup and waits for both wake and unlock", async () => {
    const harness = await makeHarness({ captureEnabled: true });

    try {
      expect(harness.starts()).toBe(1);
      await Effect.runPromise(harness.capture.handlePowerEvent("lock-screen"));
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      expect(harness.stops()).toBe(1);
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      expect(harness.starts()).toBe(1);
      await Effect.runPromise(
        harness.capture.handlePowerEvent("unlock-screen")
      );
      await harness.settled();
      expect(harness.starts()).toBe(2);
      expect(harness.accessModes()).toStrictEqual(["check", "check"]);
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      expect(harness.starts()).toBe(2);
    } finally {
      await harness.close();
    }
  });
});

it.effect(
  "finishes an accepted capture setting when its caller is interrupted",
  () =>
    Effect.gen(function* () {
      const entered = yield* Deferred.make<boolean>();
      const save = yield* Deferred.make<boolean>();
      let isStored = false;
      yield* Effect.gen(function* () {
        const recorder = yield* Recorder;

        const mutation = yield* recorder
          .setCaptureEnabled(true)
          .pipe(Effect.forkScoped);

        yield* Deferred.await(entered);

        const cancelled = yield* Fiber.interrupt(mutation).pipe(
          Effect.forkScoped
        );

        yield* Effect.yieldNow;
        yield* Deferred.succeed(save, true);
        yield* Fiber.join(cancelled);
        expect(isStored).toBe(true);
        expect((yield* recorder.getCaptureStatus).captureEnabled).toBe(true);
      }).pipe(
        Effect.provide(
          Recorder.layer().pipe(
            Layer.provide(
              Layer.merge(
                captureSourceLayer(() => Effect.succeed(session)),
                Layer.succeed(RecorderPreferenceStore, {
                  load: Effect.succeed(null),
                  save: ({ captureEnabled }) =>
                    Deferred.succeed(entered, true).pipe(
                      Effect.andThen(Deferred.await(save)),
                      Effect.andThen(
                        Effect.sync(() => {
                          isStored = captureEnabled;
                        })
                      )
                    ),
                })
              )
            )
          )
        )
      );
    })
);

describe("pending collector ownership", () => {
  it("cancels acquisition on suspend and keeps status and disable responsive", async () => {
    const entered = Deferred.makeUnsafe<boolean>();
    let hasCleanedUp = false;

    const harness = await makeHarness(undefined, {
      acquireSession: Effect.gen(function* () {
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            hasCleanedUp = true;
          })
        );
        yield* Deferred.succeed(entered, true);

        return yield* Effect.never;
      }),
    });

    try {
      const status = await Effect.runPromise(
        harness.capture.setCaptureEnabled(true)
      );

      expect(status.captureState).toBe("starting");
      await Effect.runPromise(Deferred.await(entered));
      const pending = await Effect.runPromise(harness.capture.getCaptureStatus);
      expect(pending.captureState).toBe("starting");
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      expect(hasCleanedUp).toBe(true);
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      expect(harness.starts()).toBe(1);
      const stopped = await Effect.runPromise(harness.capture.getCaptureStatus);
      expect(stopped.captureState).toBe("stopped");
    } finally {
      await harness.close();
    }
  });

  it("waits for retiring capture before publishing a replacement", async () => {
    const retiring = Deferred.makeUnsafe<boolean>();
    const release = Deferred.makeUnsafe<boolean>();
    let live = 0;
    let maximum = 0;

    const harness = await makeHarness(
      { captureEnabled: true },
      {
        acquireSession: Effect.acquireRelease(
          Effect.sync(() => {
            live += 1;
            maximum = Math.max(maximum, live);

            return session;
          }),
          () =>
            Deferred.succeed(retiring, true).pipe(
              Effect.andThen(Deferred.await(release)),
              Effect.andThen(
                Effect.sync(() => {
                  live -= 1;
                })
              )
            )
        ),
      }
    );

    const suspension = Effect.runFork(
      harness.capture.handlePowerEvent("suspend")
    );

    try {
      await Effect.runPromise(Deferred.await(retiring));
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      expect(harness.starts()).toBe(1);
      await Effect.runPromise(Deferred.succeed(release, true));
      await Effect.runPromise(Fiber.join(suspension));
      const status = await harness.settled();
      expect(status.captureState).toBe("ready");
      expect(harness.starts()).toBe(2);
      expect(maximum).toBe(1);
    } finally {
      await Effect.runPromise(Deferred.succeed(release, true));
      await harness.close();
    }
  });

  it("joins pending acquisition on shutdown and rejects a restart", async () => {
    const entered = Deferred.makeUnsafe<boolean>();

    const harness = await makeHarness(undefined, {
      acquireSession: Deferred.succeed(entered, true).pipe(
        Effect.andThen(Effect.never)
      ),
    });

    try {
      await Effect.runPromise(harness.capture.setCaptureEnabled(true));
      await Effect.runPromise(Deferred.await(entered));
      await Effect.runPromise(harness.capture.shutdown);
      expect(harness.stops()).toBe(1);

      const error = await Effect.runPromise(
        harness.capture.retryCapture.pipe(Effect.flip)
      );

      expect(error.reason).toBe("shuttingDown");
      expect(harness.starts()).toBe(1);
    } finally {
      await harness.close();
    }
  });

  it.effect("does not automatically retry denied permission", () => {
    let starts = 0;
    const accessModes: Array<CaptureAccessMode> = [];

    return Effect.gen(function* () {
      const recorder = yield* Recorder;
      yield* recorder.run.pipe(Effect.forkScoped);
      yield* recorder.getCaptureStatus.pipe(
        Effect.repeat({
          until: (status) => status.historyAvailability === "available",
        })
      );
      yield* TestClock.adjust("1 minute");
      expect(starts).toBe(1);
      expect(yield* recorder.getCaptureStatus).toMatchObject({
        captureEnabled: true,
        captureState: "failed",
      });
      yield* recorder.retryCapture;
      yield* TestClock.adjust("1 minute");
      expect(starts).toBe(2);
      expect(accessModes).toStrictEqual(["check", "request"]);
    }).pipe(
      Effect.provide(
        Recorder.layer().pipe(
          Layer.provide(
            Layer.merge(
              Layer.succeed(RecorderPreferenceStore, {
                load: Effect.succeed({ captureEnabled: true }),
                save: () => Effect.void,
              }),
              captureSourceLayer((access) =>
                Effect.suspend(() => {
                  accessModes.push(access);
                  starts += 1;

                  return Effect.fail(
                    new CollectorFailure({
                      reason: "permissionDenied",
                      cause: "denied",
                    })
                  );
                })
              )
            )
          )
        )
      )
    );
  });

  it.effect(
    "applies the existing recovery budget to runtime health failures",
    () =>
      Effect.gen(function* () {
        let starts = 0;
        let stops = 0;

        yield* Effect.gen(function* () {
          const recorder = yield* Recorder;
          yield* recorder.run.pipe(Effect.forkScoped);
          yield* recorder.getCaptureStatus.pipe(
            Effect.repeat({
              until: (status) => status.historyAvailability === "available",
            })
          );
          yield* TestClock.adjust("0 millis");
          yield* TestClock.adjust("1 second");
          yield* TestClock.adjust("2 seconds");
          yield* TestClock.adjust("3 seconds");
          yield* TestClock.adjust("1 minute");
          expect(starts).toBe(4);
          expect(stops).toBe(4);
          expect(yield* recorder.getCaptureStatus).toMatchObject({
            captureEnabled: true,
            captureState: "failed",
          });
          yield* recorder.setCaptureEnabled(false);
          yield* TestClock.adjust("1 minute");
          expect(starts).toBe(4);
          expect((yield* recorder.getCaptureStatus).captureState).toBe(
            "stopped"
          );
        }).pipe(
          Effect.provide(
            Recorder.layer().pipe(
              Layer.provide(
                Layer.merge(
                  Layer.succeed(RecorderPreferenceStore, {
                    load: Effect.succeed({ captureEnabled: true }),
                    save: () => Effect.void,
                  }),
                  captureSourceLayer(() =>
                    Effect.gen(function* () {
                      starts += 1;
                      yield* Effect.addFinalizer(() =>
                        Effect.sync(() => {
                          stops += 1;
                        })
                      );

                      return {
                        ...session,
                        waitForFailure: Effect.fail(
                          new CollectorFailure({
                            reason: "captureUnhealthy",
                            cause: "Capture heartbeat stalled",
                          })
                        ),
                      };
                    })
                  )
                )
              )
            )
          )
        );
      })
  );

  it.effect("preserves explicit consent intent while history is starting", () =>
    Effect.gen(function* () {
      const ready = yield* Deferred.make<boolean>();
      const accessModes: Array<CaptureAccessMode> = [];

      yield* Effect.gen(function* () {
        const recorder = yield* Recorder;
        yield* recorder.run.pipe(Effect.forkScoped);
        yield* TestClock.adjust("0 millis");
        yield* recorder.setCaptureEnabled(true);
        expect((yield* recorder.getCaptureStatus).historyAvailability).toBe(
          "collectorUnavailable"
        );
        yield* Deferred.succeed(ready, true);
        yield* recorder.getCaptureStatus.pipe(
          Effect.repeat({ until: (status) => status.captureState === "ready" })
        );
        expect(accessModes).toStrictEqual(["request"]);
      }).pipe(
        Effect.provide(
          Recorder.layer().pipe(
            Layer.provide(
              Layer.merge(
                Layer.succeed(RecorderPreferenceStore, {
                  load: Effect.succeed({ captureEnabled: false }),
                  save: () => Effect.void,
                }),
                Layer.succeed(CollectorSessionSource, {
                  open: Deferred.await(ready).pipe(
                    Effect.as({
                      ...session,
                      waitForFailure: Effect.never,
                      acquireCapture: (access: CaptureAccessMode) =>
                        Effect.sync(() => {
                          accessModes.push(access);

                          return session;
                        }),
                    })
                  ),
                })
              )
            )
          )
        )
      );
    })
  );

  it.each([false, true])(
    "propagates collector defects without retrying (release failure: %s)",
    async (hasReleaseDefect) => {
      const harness = await makeHarness(undefined, {
        recoveryAttempts: 3,
        recoveryDelay: 1,
        acquireSession: hasReleaseDefect
          ? Effect.fail(
              new CollectorFailure({
                reason: "unavailable",
                cause: "acquisition failed",
              })
            ).pipe(Effect.ensuring(Effect.die(new Error("release defect"))))
          : Effect.die(new Error("acquisition defect")),
      });

      try {
        await Effect.runPromise(harness.capture.setCaptureEnabled(true));
        const exit = await Effect.runPromise(Fiber.await(harness.running));
        expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);
        expect(harness.starts()).toBe(1);
      } finally {
        await harness.close();
      }
    }
  );
});
