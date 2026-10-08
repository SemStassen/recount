import { assert, describe, it } from "@effect/vitest";
import { Context, Deferred, Effect, Exit, Fiber, Layer, Scope } from "effect";
import { expect, vi } from "vite-plus/test";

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

      assert.strictEqual(initialStatus.captureState, "stopped");

      const enabled = await Effect.runPromise(
        harness.capture.setCaptureEnabled(true)
      );

      assert.deepStrictEqual(enabled, {
        captureEnabled: true,
        captureState: "ready",
        historyAvailability: "available",
      });
      assert.deepStrictEqual(
        await Effect.runPromise(
          harness.capture.getRecordedActivitySummary(recordedActivityQuery)
        ),
        emptyRecordedActivitySummary
      );
      assert.strictEqual(harness.starts(), 1);
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      assert.strictEqual(harness.stops(), 1);
      assert.deepStrictEqual(harness.stored(), { captureEnabled: false });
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
        assert.strictEqual(queryCancelled.mock.calls.length, 1);
      });

      const result = await Effect.runPromise(Fiber.await(query));
      assert.strictEqual(result._tag, "Failure");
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
        assert.strictEqual(status.captureState, "failed");
      });
      assert.strictEqual(harness.stored()?.captureEnabled, true);

      const retried = await Effect.runPromise(capture.retryCapture);
      assert.strictEqual(retried.captureState, "ready");
      assert.strictEqual(harness.starts(), 2);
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
      assert.strictEqual(
        status.historyAvailability,
        "unavailableWhileDisabled"
      );

      const retried = await Effect.runPromise(harness.capture.retryCapture);
      assert.deepStrictEqual(retried, status);
      assert.strictEqual(harness.starts(), 0);
      assert.deepStrictEqual(harness.stored(), { captureEnabled: false });

      const error = await Effect.runPromise(
        harness.capture
          .getRecordedActivitySummary(recordedActivityQuery)
          .pipe(Effect.flip)
      );

      assert.instanceOf(error, RecorderError);
      assert.strictEqual(error.reason, "historyUnavailableWhileDisabled");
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

      const exit = await Effect.runPromiseExit(
        harness.capture.setCaptureEnabled(true)
      );

      assert.strictEqual(exit._tag, "Failure");
      assert.strictEqual(harness.starts(), 0);
    } finally {
      await harness.close();
    }
  });
});

describe("capture recovery", () => {
  it("bounds automatic recovery", async () => {
    const harness = await makeHarness(
      { captureEnabled: true },
      {
        recoveryAttempts: 2,
        recoveryDelay: 1,
        acquireSession: Effect.fail(
          new ScreenpipeError({ cause: "collector failed" })
        ),
      }
    );

    const { capture } = harness;

    try {
      await vi.waitFor(() => {
        assert.strictEqual(harness.starts(), 3);
      });
      const status = await Effect.runPromise(capture.getCaptureStatus);
      assert.strictEqual(status.captureState, "failed");
    } finally {
      await harness.close();
    }
  });
});

describe("local capture power events", () => {
  it("restores enabled capture on startup and waits for both wake and unlock", async () => {
    const harness = await makeHarness({ captureEnabled: true });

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
      await Effect.runPromise(harness.capture.setCaptureEnabled(false));
      await Effect.runPromise(harness.capture.handlePowerEvent("suspend"));
      await Effect.runPromise(harness.capture.handlePowerEvent("resume"));
      assert.strictEqual(harness.starts(), 2);
    } finally {
      await harness.close();
    }
  });
});
