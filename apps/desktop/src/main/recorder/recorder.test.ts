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
  Stream,
} from "effect";
import { TestClock } from "effect/testing";
import { vi } from "vite-plus/test";

import { recordedActivityQuery } from "../../../tests/fixtures/recorded-activity-query.ts";
import { emptyRecordedActivitySummary } from "../../../tests/fixtures/recorded-activity-summary.ts";
import { RecorderError } from "./errors.ts";
import { RecorderPreferenceStore } from "./preference-store.ts";
import { Recorder } from "./recorder.ts";
import { RecordingEngine, RecordingEngineFailure } from "./recording-engine.ts";
import type {
  CaptureAccessMode,
  CaptureSession,
  RecordingEngineSession,
} from "./recording-engine.ts";

const captureSession: CaptureSession = { waitForFailure: Effect.never };

type RecordedHistory = Pick<
  RecordingEngineSession,
  "getRecordedActivitySummary" | "getRecordedActivityEvidence"
>;

const recordedHistory: RecordedHistory = {
  getRecordedActivitySummary: () =>
    Effect.succeed(emptyRecordedActivitySummary),
  getRecordedActivityEvidence: (query) =>
    Effect.succeed({ ...query, observations: [] }),
};

const captureSourceLayer = (
  acquire: RecordingEngineSession["acquireCapture"],
  history: RecordedHistory = recordedHistory
) =>
  Layer.succeed(RecordingEngine, {
    open: Effect.succeed({
      ...history,
      acquireCapture: acquire,
      waitForFailure: Effect.never,
    }),
  });

type PreferenceStore = Context.Service.Shape<typeof RecorderPreferenceStore>;

type RecorderPreferences = Parameters<PreferenceStore["save"]>[0];

interface HarnessOptions {
  readonly save?: PreferenceStore["save"];
  readonly acquireCapture?: Effect.Effect<
    CaptureSession,
    RecordingEngineFailure,
    Scope.Scope
  >;
  readonly history?: Partial<RecordedHistory>;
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
        captureSourceLayer(
          (access) =>
            Effect.gen(function* () {
              accessModes.push(access);
              starts += 1;
              yield* Effect.addFinalizer(() =>
                Effect.sync(() => {
                  stops += 1;
                })
              );

              return yield* (
                options.acquireCapture ?? Effect.succeed(captureSession)
              );
            }),
          { ...recordedHistory, ...options.history }
        )
      ),
      Layer.provide(
        Layer.succeed(RecorderPreferenceStore, {
          load: Effect.sync(() => stored ?? null),
          save: (state) =>
            (options.save?.(state) ?? Effect.void).pipe(
              Effect.andThen(
                Effect.sync(() => {
                  stored = state;
                })
              )
            ),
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
      expect(status.capture.phase).not.toBe("starting");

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
    // The Recorder shuts down when its scope closes.
    shutdown: Scope.close(scope, Exit.void),
    close: async () => {
      await Effect.runPromise(Scope.close(scope, Exit.void));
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

      expect(initialStatus.capture.phase).toBe("stopped");

      await Effect.runPromise(harness.capture.setCaptureEnabled(true));
      const enabled = await harness.settled();

      expect(enabled).toStrictEqual({
        captureEnabled: true,
        capture: { phase: "ready" },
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

  it("publishes each distinct capture status once", async () => {
    const harness = await makeHarness();

    try {
      const subscription = await Effect.runPromise(
        harness.capture.captureStatusChanges.pipe(
          Stream.take(4),
          Stream.runCollect,
          Effect.forkDetach({ startImmediately: true })
        )
      );

      await Effect.runPromise(harness.capture.setCaptureEnabled(true));
      await harness.settled();
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      const statuses = await Effect.runPromise(Fiber.join(subscription));

      await expect(
        Effect.runPromise(harness.capture.getCaptureStatus)
      ).resolves.toStrictEqual(statuses.at(-1));
      expect(statuses).toStrictEqual([
        {
          captureEnabled: false,
          capture: { phase: "stopped" },
          historyAvailability: "available",
        },
        {
          captureEnabled: true,
          capture: { phase: "starting" },
          historyAvailability: "available",
        },
        {
          captureEnabled: true,
          capture: { phase: "ready" },
          historyAvailability: "available",
        },
        {
          captureEnabled: false,
          capture: { phase: "stopped" },
          historyAvailability: "available",
        },
      ]);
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
        history: {
          getRecordedActivitySummary: () =>
            Deferred.succeed(queryStarted, true).pipe(
              Effect.andThen(Effect.never),
              Effect.ensuring(Effect.sync(queryCancelled))
            ),
        },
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
      await Effect.runPromise(harness.shutdown);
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

  it("preserves capture enablement across capture failure and manual retry", async () => {
    const exited = Deferred.makeUnsafe<boolean>();
    let acquisitions = 0;

    const harness = await makeHarness(
      { captureEnabled: true },
      {
        acquireCapture: Effect.suspend(() => {
          acquisitions += 1;

          return Effect.succeed(
            acquisitions === 1
              ? {
                  ...captureSession,
                  waitForFailure: Deferred.await(exited).pipe(
                    Effect.andThen(
                      Effect.fail(
                        new RecordingEngineFailure({
                          reason: "captureUnhealthy",
                          cause: "Fixture capture heartbeat stalled",
                        })
                      )
                    )
                  ),
                }
              : captureSession
          );
        }),
      }
    );

    const { capture } = harness;

    try {
      await Effect.runPromise(Deferred.succeed(exited, true));
      await vi.waitFor(async () => {
        const status = await Effect.runPromise(capture.getCaptureStatus);
        expect(status).toMatchObject({
          capture: { phase: "failed", reason: "unavailable" },
          historyAvailability: "available",
        });
      });
      expect(harness.stored()?.captureEnabled).toBe(true);
      await expect(
        Effect.runPromise(
          capture.getRecordedActivitySummary(recordedActivityQuery)
        )
      ).resolves.toStrictEqual(emptyRecordedActivitySummary);

      await Effect.runPromise(capture.retryCapture);
      const retried = await harness.settled();
      expect(retried.capture.phase).toBe("ready");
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
      await Effect.runPromise(harness.shutdown);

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
              new RecordingEngineFailure({
                reason: "unavailable",
                cause: "recording engine failed",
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
        capture: { phase: "failed", reason: "unavailable" },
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
                captureSourceLayer(() => Effect.succeed(captureSession)),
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

describe("capture lifetime ownership", () => {
  it("cancels acquisition on suspend and keeps status and disable responsive", async () => {
    const entered = Deferred.makeUnsafe<boolean>();
    let hasCleanedUp = false;

    const harness = await makeHarness(undefined, {
      acquireCapture: Effect.gen(function* () {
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

      expect(status.capture.phase).toBe("starting");
      await Effect.runPromise(Deferred.await(entered));
      const pending = await Effect.runPromise(harness.capture.getCaptureStatus);
      expect(pending.capture.phase).toBe("starting");
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      expect(hasCleanedUp).toBe(true);
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      expect(harness.starts()).toBe(1);
      const stopped = await Effect.runPromise(harness.capture.getCaptureStatus);
      expect(stopped.capture.phase).toBe("stopped");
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
        acquireCapture: Effect.acquireRelease(
          Effect.sync(() => {
            live += 1;
            maximum = Math.max(maximum, live);

            return captureSession;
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
      expect(status.capture.phase).toBe("ready");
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
      acquireCapture: Deferred.succeed(entered, true).pipe(
        Effect.andThen(Effect.never)
      ),
    });

    try {
      await Effect.runPromise(harness.capture.setCaptureEnabled(true));
      await Effect.runPromise(Deferred.await(entered));
      await Effect.runPromise(harness.shutdown);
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
        capture: { phase: "failed", reason: "permissionRequired" },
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
                    new RecordingEngineFailure({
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
            capture: { phase: "failed", reason: "unavailable" },
          });
          yield* recorder.setCaptureEnabled(false);
          yield* TestClock.adjust("1 minute");
          expect(starts).toBe(4);
          expect((yield* recorder.getCaptureStatus).capture.phase).toBe(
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
                        ...captureSession,
                        waitForFailure: Effect.fail(
                          new RecordingEngineFailure({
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
          "recordingEngineUnavailable"
        );
        yield* Deferred.succeed(ready, true);
        yield* recorder.getCaptureStatus.pipe(
          Effect.repeat({ until: (status) => status.capture.phase === "ready" })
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
                Layer.succeed(RecordingEngine, {
                  open: Deferred.await(ready).pipe(
                    Effect.as({
                      ...recordedHistory,
                      waitForFailure: Effect.never,
                      acquireCapture: (access: CaptureAccessMode) =>
                        Effect.sync(() => {
                          accessModes.push(access);

                          return captureSession;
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
    "propagates capture defects without retrying (release failure: %s)",
    async (hasReleaseDefect) => {
      const harness = await makeHarness(undefined, {
        recoveryAttempts: 3,
        recoveryDelay: 1,
        acquireCapture: hasReleaseDefect
          ? Effect.fail(
              new RecordingEngineFailure({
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
        await expect(harness.close()).rejects.toBeDefined();
      }
    }
  );
});

describe("capture intent persistence", () => {
  it("inhibits capture and handles lock/history while an older Enable write is pending", async () => {
    const entered = Deferred.makeUnsafe<boolean>();
    const release = Deferred.makeUnsafe<boolean>();

    const harness = await makeHarness(
      { captureEnabled: true },
      {
        save: (preferences) =>
          preferences.captureEnabled
            ? Deferred.succeed(entered, true).pipe(
                Effect.andThen(Deferred.await(release))
              )
            : Effect.void,
      }
    );

    const enabling = Effect.runFork(harness.capture.setCaptureEnabled(true));

    try {
      await Effect.runPromise(Deferred.await(entered));

      const disabling = Effect.runFork(
        harness.capture.setCaptureEnabled(false)
      );

      await vi.waitFor(async () => {
        const status = await Effect.runPromise(
          harness.capture.getCaptureStatus
        );

        expect(status.captureEnabled).toBe(false);
        expect(harness.stops()).toBe(1);
      });
      await Effect.runPromise(
        harness.capture
          .handlePowerEvent("lock-screen")
          .pipe(Effect.timeout("1 second"))
      );
      await expect(
        Effect.runPromise(
          harness.capture.getRecordedActivitySummary(recordedActivityQuery)
        )
      ).resolves.toStrictEqual(emptyRecordedActivitySummary);
      await Effect.runPromise(Deferred.succeed(release, true));
      await Effect.runPromise(Fiber.join(enabling));
      await Effect.runPromise(Fiber.join(disabling));
      await Effect.runPromise(
        harness.capture.handlePowerEvent("unlock-screen")
      );
      expect(harness.starts()).toBe(1);
      expect(harness.stored()).toStrictEqual({ captureEnabled: false });
      await expect(
        Effect.runPromise(harness.capture.getCaptureStatus)
      ).resolves.toStrictEqual({
        captureEnabled: false,
        capture: { phase: "stopped" },
        historyAvailability: "available",
      });
    } finally {
      await Effect.runPromise(Deferred.succeed(release, true));
      await harness.close();
    }
  });

  it("shuts down without waiting for disk and ignores a late Enable completion", async () => {
    const entered = Deferred.makeUnsafe<boolean>();
    const release = Deferred.makeUnsafe<boolean>();

    const harness = await makeHarness(undefined, {
      save: () =>
        Deferred.succeed(entered, true).pipe(
          Effect.andThen(Deferred.await(release))
        ),
    });

    const enabling = Effect.runFork(harness.capture.setCaptureEnabled(true));

    try {
      await Effect.runPromise(Deferred.await(entered));
      await Effect.runPromise(
        harness.shutdown.pipe(Effect.timeout("1 second"))
      );
      await Effect.runPromise(Deferred.succeed(release, true));
      await Effect.runPromise(Fiber.join(enabling));
      expect(harness.starts()).toBe(0);
      const status = await Effect.runPromise(harness.capture.getCaptureStatus);
      expect(status.capture.phase).toBe("stopped");
    } finally {
      await Effect.runPromise(Deferred.succeed(release, true));
      await harness.close();
    }
  });

  it("joins capture cleanup and surfaces its defect on Disable and at the root", async () => {
    const defect = new Error("capture cleanup defect");

    const harness = await makeHarness(
      { captureEnabled: true },
      {
        acquireCapture: Effect.addFinalizer(() => Effect.die(defect)).pipe(
          Effect.as(captureSession)
        ),
      }
    );

    const disabled = await Effect.runPromiseExit(
      harness.capture.setCaptureEnabled(false)
    );

    const root = await Effect.runPromise(Fiber.await(harness.running));
    expect(Exit.isFailure(disabled) && Cause.pretty(disabled.cause)).toContain(
      defect.message
    );
    expect(Exit.isFailure(root) && Cause.pretty(root.cause)).toContain(
      defect.message
    );
    expect(harness.stored()).toStrictEqual({ captureEnabled: false });
    expect(harness.stops()).toBe(1);
    await expect(harness.close()).rejects.toBeDefined();
  });
});
