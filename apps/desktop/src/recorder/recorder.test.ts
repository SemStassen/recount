import { describe, expect, it } from "@effect/vitest";
import { Context, Deferred, Effect, Exit, Fiber, Layer, Scope } from "effect";
import { TestClock } from "effect/testing";
import { vi } from "vite-plus/test";

import { recordedActivityQuery } from "../../tests/fixtures/recorded-activity-query.ts";
import { emptyRecordedActivitySummary } from "../../tests/fixtures/recorded-activity-summary.ts";
import { RecorderError } from "./errors.ts";
import { RecorderPreferenceStore } from "./preference-store.ts";
import { Recorder } from "./recorder.ts";
import { ScreenpipeError } from "./screenpipe/errors.ts";
import type { ScreenpipeSession } from "./screenpipe/session.ts";

const session = {
  getRecordedActivitySummary: () =>
    Effect.succeed(emptyRecordedActivitySummary),
  getRecordedActivityEvidence: (query: { start: number; end: number }) =>
    Effect.succeed({ ...query, observations: [] }),
  waitForExit: Effect.never,
};

type PreferenceStore = Context.Service.Shape<typeof RecorderPreferenceStore>;

type RecorderPreferences = Parameters<PreferenceStore["save"]>[0];

interface HarnessOptions {
  readonly acquireSession?: Effect.Effect<
    ScreenpipeSession,
    ScreenpipeError,
    Scope.Scope
  >;
  readonly start?: boolean;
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
  const scope = Scope.makeUnsafe();

  const capture = await Effect.runPromise(
    Recorder.layer({
      recoveryAttempts: options.recoveryAttempts ?? 0,
      recoveryDelay: options.recoveryDelay ?? 1000,
      acquireSession: Effect.gen(function* () {
        starts += 1;
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            stops += 1;
          })
        );

        return yield* options.acquireSession ?? Effect.succeed(session);
      }),
    }).pipe(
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

  if (options.start !== false) {
    await Effect.runPromise(capture.start);
  }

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

describe("recorder capability", () => {
  it("starts and pauses local capture without an account session", async () => {
    const harness = await makeHarness();

    try {
      const initialStatus = await Effect.runPromise(
        harness.capture.getCaptureStatus
      );

      expect(initialStatus.captureState).toBe("stopped");

      const enabled = await Effect.runPromise(
        harness.capture.setCaptureEnabled(true)
      );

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
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      expect(harness.stops()).toBe(1);
      expect(harness.stored()).toStrictEqual({ captureEnabled: false });
    } finally {
      await harness.close();
    }
  });

  it("cancels outstanding history queries when capture is disabled", async () => {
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
      await vi.waitFor(() => {
        expect(queryCancelled).toHaveBeenCalledOnce();
      });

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
                  waitForExit: Deferred.await(exited).pipe(Effect.asVoid),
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

      const retried = await Effect.runPromise(capture.retryCapture);
      expect(retried.captureState).toBe("ready");
      expect(harness.starts()).toBe(2);
    } finally {
      await harness.close();
    }
  });

  it("states the disabled history limitation explicitly", async () => {
    const harness = await makeHarness({
      captureEnabled: false,
    });

    try {
      const status = await Effect.runPromise(harness.capture.getCaptureStatus);
      expect(status.historyAvailability).toBe("unavailableWhileDisabled");

      const retried = await Effect.runPromise(harness.capture.retryCapture);
      expect(retried).toStrictEqual(status);
      expect(harness.starts()).toBe(0);
      expect(harness.stored()).toStrictEqual({ captureEnabled: false });

      const error = await Effect.runPromise(
        harness.capture
          .getRecordedActivitySummary(recordedActivityQuery)
          .pipe(Effect.flip)
      );

      expect(error).toBeInstanceOf(RecorderError);
      expect(error.reason).toBe("historyUnavailableWhileDisabled");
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

    const recorderLayer = Recorder.layer({
      recoveryAttempts: 2,
      recoveryDelay: 1000,
      acquireSession: Effect.suspend(() => {
        starts += 1;

        return Effect.fail(new ScreenpipeError({ cause: "collector failed" }));
      }),
    }).pipe(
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
      yield* capture.start;
      expect(starts).toBe(1);
      yield* TestClock.adjust("1 second");
      expect(starts).toBe(2);
      yield* TestClock.adjust("2 seconds");
      expect(starts).toBe(3);

      // Exceed the next possible retry delay without stopping the Recorder first.
      yield* TestClock.adjust("1 minute");
      expect(starts).toBe(3);
      expect(yield* capture.getCaptureStatus).toStrictEqual({
        captureEnabled: true,
        captureState: "failed",
        historyAvailability: "captureUnavailable",
      });
    }).pipe(Effect.provide(recorderLayer));
  });
});

describe("pending capture startup", () => {
  it.each(["lock-screen", "disable", "shutdown"] as const)(
    "%s cancels acquisition without waiting for readiness",
    async (action) => {
      const entered = Deferred.makeUnsafe<boolean>();

      const harness = await makeHarness(
        { captureEnabled: true },
        {
          start: false,
          acquireSession: Deferred.succeed(entered, true).pipe(
            Effect.andThen(Effect.never)
          ),
        }
      );

      try {
        expect(harness.starts()).toBe(0);
        const startup = Effect.runFork(harness.capture.start);
        await Effect.runPromise(Deferred.await(entered));

        const startingStatus = await Effect.runPromise(
          harness.capture.getCaptureStatus
        );

        expect(startingStatus.captureState).toBe("starting");

        const actions = {
          disable: harness.capture.setCaptureEnabled(false),
          shutdown: harness.capture.shutdown,
          "lock-screen": harness.capture.handlePowerEvent("lock-screen"),
        };

        await Effect.runPromise(actions[action]);
        await Effect.runPromise(Fiber.join(startup));
        expect(harness.stops()).toBe(1);

        const stoppedStatus = await Effect.runPromise(
          harness.capture.getCaptureStatus
        );

        expect(stoppedStatus.captureState).toBe("stopped");
      } finally {
        await harness.close();
      }
    }
  );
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
      expect(harness.starts()).toBe(2);
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      expect(harness.starts()).toBe(2);
    } finally {
      await harness.close();
    }
  });
});
