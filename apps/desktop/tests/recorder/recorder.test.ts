import { describe, expect, it } from "@effect/vitest";
import type { RecordedActivityStatus } from "@recount/app-ui/host";
import { Cause, Deferred, Effect, Exit, Fiber } from "effect";
import { TestClock } from "effect/testing";

import { RecorderPreferenceStoreError } from "../../src/main/recorder/errors.ts";
import { RecordingEngineFailure } from "../../src/main/recorder/recording-engine.ts";
import { recordedActivityQuery } from "../fixtures/recorded-activity-query.ts";
import { makeRecorderHarness } from "../harness/recorder.ts";
import type { RecorderHarness } from "../harness/recorder.ts";

const unavailable = new RecordingEngineFailure({
  reason: "unavailable",
  cause: "The test engine is unavailable.",
});

describe("consent and privacy", () => {
  it.effect("capture starts only when the user enables it", () =>
    Effect.gen(function* () {
      const harness = yield* makeRecorderHarness();
      yield* harness.awaitStatus({ historyAvailability: "available" });

      yield* harness.recorder.retryCapture;
      expect(yield* harness.log).toStrictEqual(["engine opened"]);

      yield* harness.recorder.setCaptureEnabled(true);
      yield* harness.awaitStatus({ capture: { phase: "ready" } });
      expect(yield* harness.log).toStrictEqual([
        "engine opened",
        "capture started (request)",
      ]);
    })
  );

  it.effect(
    "a capture restored at launch or after sleep never prompts, and waits for both wake and unlock",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeRecorderHarness({ captureEnabled: true });
        yield* harness.awaitStatus({ capture: { phase: "ready" } });

        yield* harness.recorder.handlePowerEvent("lock-screen");
        yield* harness.recorder.handlePowerEvent("suspend");
        yield* harness.recorder.handlePowerEvent("resume");
        expect((yield* harness.recorder.getCaptureStatus).capture.phase).toBe(
          "stopped"
        );

        yield* harness.recorder.handlePowerEvent("unlock-screen");
        yield* harness.awaitStatus({ capture: { phase: "ready" } });
        expect(yield* harness.log).toStrictEqual([
          "engine opened",
          "capture started (check)",
          "capture stopped",
          "capture started (check)",
        ]);
      })
  );

  for (const [action, stopCapture, historyAvailability] of [
    [
      "Disable",
      (harness) => harness.recorder.setCaptureEnabled(false),
      "available",
    ],
    [
      "Disable that cannot be saved",
      (harness) =>
        harness.recorder.setCaptureEnabled(false).pipe(Effect.ignore),
      "available",
    ],
    [
      "screen lock",
      (harness) => harness.recorder.handlePowerEvent("lock-screen"),
      "available",
    ],
    [
      "sleep",
      (harness) => harness.recorder.handlePowerEvent("suspend"),
      "available",
    ],
    ["quit", (harness) => harness.shutdown, "recordingEngineUnavailable"],
  ] satisfies ReadonlyArray<
    readonly [
      string,
      (harness: RecorderHarness) => Effect.Effect<void, unknown>,
      RecordedActivityStatus["historyAvailability"],
    ]
  >) {
    it.effect(`${action} stops capture`, () =>
      Effect.gen(function* () {
        const harness = yield* makeRecorderHarness({
          captureEnabled: true,
          savePreferences: () =>
            action === "Disable that cannot be saved"
              ? Effect.fail(new RecorderPreferenceStoreError({ cause: "full" }))
              : Effect.void,
        });

        yield* harness.awaitStatus({ capture: { phase: "ready" } });
        yield* stopCapture(harness);

        expect(yield* harness.log).toContain("capture stopped");
        expect(yield* harness.recorder.getCaptureStatus).toMatchObject({
          capture: { phase: "stopped" },
          historyAvailability,
        });
      })
    );
  }

  for (const overtakenBy of ["Disable", "quit"] as const) {
    it.effect(
      `a pending Enable overtaken by ${overtakenBy} does not turn capture back on`,
      () =>
        Effect.gen(function* () {
          const saving = yield* Deferred.make<boolean>();
          const release = yield* Deferred.make<boolean>();

          const harness = yield* makeRecorderHarness({
            savePreferences: ({ captureEnabled }) =>
              captureEnabled
                ? Deferred.succeed(saving, true).pipe(
                    Effect.andThen(Deferred.await(release))
                  )
                : Effect.void,
          });

          yield* harness.awaitStatus({ historyAvailability: "available" });

          const enabling = yield* harness.recorder
            .setCaptureEnabled(true)
            .pipe(Effect.forkChild);

          yield* Deferred.await(saving);

          const overtaking = yield* (
            overtakenBy === "Disable"
              ? harness.recorder.setCaptureEnabled(false)
              : harness.shutdown
          ).pipe(Effect.forkChild({ startImmediately: true }));

          yield* Deferred.succeed(release, true);
          yield* Fiber.await(enabling);
          yield* Fiber.await(overtaking);

          expect(yield* harness.log).not.toContain("capture started (request)");
          expect((yield* harness.recorder.getCaptureStatus).capture.phase).toBe(
            "stopped"
          );
        })
    );
  }

  it.effect("a denied permission is not retried automatically", () =>
    Effect.gen(function* () {
      const harness = yield* makeRecorderHarness({
        captureEnabled: true,
        acquireCapture: (attempt) =>
          attempt === 1
            ? Effect.fail(
                new RecordingEngineFailure({
                  reason: "permissionDenied",
                  cause: "denied",
                })
              )
            : Effect.void,
      });

      yield* harness.awaitStatus({
        capture: { phase: "failed", reason: "permissionRequired" },
      });

      yield* TestClock.adjust("1 minute");
      expect(yield* harness.log).toStrictEqual([
        "engine opened",
        "capture failed to start (check)",
      ]);

      yield* harness.recorder.retryCapture;
      yield* harness.awaitStatus({ capture: { phase: "ready" } });
      expect((yield* harness.log).at(-1)).toBe("capture started (request)");
    })
  );
});

describe("recovery", () => {
  for (const failing of ["engine", "capture"] as const) {
    it.effect(
      `${failing} failures are retried within the recovery budget`,
      () =>
        Effect.gen(function* () {
          const harness = yield* makeRecorderHarness({
            captureEnabled: true,
            recoveryAttempts: 2,
            openEngine: () =>
              failing === "engine" ? Effect.fail(unavailable) : Effect.void,
            acquireCapture: () =>
              failing === "capture" ? Effect.fail(unavailable) : Effect.void,
          });

          yield* TestClock.adjust("1 hour");

          const failedAttempts = (yield* harness.log).filter((event) =>
            event.includes("failed to")
          );

          expect(failedAttempts).toHaveLength(3);
          expect(yield* harness.recorder.getCaptureStatus).toMatchObject({
            captureEnabled: true,
            capture: { phase: "failed", reason: "unavailable" },
          });
        })
    );
  }

  it.effect(
    "a manual retry starts capture after the automatic budget is spent",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeRecorderHarness({
          captureEnabled: true,
          recoveryAttempts: 1,
          acquireCapture: (attempt) =>
            attempt <= 2 ? Effect.fail(unavailable) : Effect.void,
        });

        yield* TestClock.adjust("1 hour");
        yield* harness.awaitStatus({ capture: { phase: "failed" } });

        yield* harness.recorder.retryCapture;
        yield* harness.awaitStatus({ capture: { phase: "ready" } });
        expect((yield* harness.log).at(-1)).toBe("capture started (request)");
      })
  );

  it.effect("a retried engine opens only after the old one has closed", () =>
    Effect.gen(function* () {
      const closing = yield* Deferred.make<boolean>();
      const release = yield* Deferred.make<boolean>();

      const harness = yield* makeRecorderHarness({
        recoveryAttempts: 0,
        openEngine: (attempt) =>
          attempt === 1
            ? Effect.addFinalizer(() =>
                Deferred.succeed(closing, true).pipe(
                  Effect.andThen(Deferred.await(release))
                )
              )
            : Effect.void,
      });

      yield* harness.awaitStatus({ historyAvailability: "available" });

      yield* harness.crashEngine();
      yield* Deferred.await(closing);
      yield* harness.recorder.retryCapture;
      yield* Deferred.succeed(release, true);
      yield* harness.awaitStatus({ historyAvailability: "available" });

      expect(yield* harness.log).toStrictEqual([
        "engine opened",
        "engine closed",
        "engine opened",
      ]);
    })
  );

  it.effect(
    "a restarted capture starts only after the old one has stopped",
    () =>
      Effect.gen(function* () {
        const stopping = yield* Deferred.make<boolean>();
        const release = yield* Deferred.make<boolean>();

        const harness = yield* makeRecorderHarness({
          captureEnabled: true,
          acquireCapture: (attempt) =>
            attempt === 1
              ? Effect.addFinalizer(() =>
                  Deferred.succeed(stopping, true).pipe(
                    Effect.andThen(Deferred.await(release))
                  )
                )
              : Effect.void,
        });

        yield* harness.awaitStatus({ capture: { phase: "ready" } });

        const sleeping = yield* harness.recorder
          .handlePowerEvent("suspend")
          .pipe(Effect.forkChild);

        yield* Deferred.await(stopping);
        yield* harness.recorder.handlePowerEvent("resume");
        yield* Deferred.succeed(release, true);
        yield* Fiber.join(sleeping);
        yield* harness.awaitStatus({ capture: { phase: "ready" } });

        expect(yield* harness.log).toStrictEqual([
          "engine opened",
          "capture started (check)",
          "capture stopped",
          "capture started (check)",
        ]);
      })
  );

  for (const failing of ["capture", "engine"] as const) {
    it.effect(
      `a ${failing} cleanup defect surfaces instead of being retried away`,
      () =>
        Effect.gen(function* () {
          const defect = new Error(`${failing} cleanup defect`);
          const dieOnCleanup = Effect.addFinalizer(() => Effect.die(defect));

          const harness = yield* makeRecorderHarness({
            captureEnabled: failing === "capture",
            recoveryAttempts: 3,
            // A typed failure must not hide the defect of the same cleanup.
            openEngine: () =>
              failing === "engine"
                ? dieOnCleanup.pipe(Effect.andThen(Effect.fail(unavailable)))
                : Effect.void,
            acquireCapture: () =>
              failing === "capture" ? dieOnCleanup : Effect.void,
          });

          if (failing === "capture") {
            yield* harness.awaitStatus({ capture: { phase: "ready" } });

            const disabled = yield* harness.recorder
              .setCaptureEnabled(false)
              .pipe(Effect.exit);

            expect(
              Exit.isFailure(disabled) && Cause.pretty(disabled.cause)
            ).toContain(defect.message);
          }

          const run = yield* Fiber.await(harness.run);
          const shutdown = yield* harness.shutdown.pipe(Effect.exit);

          for (const exit of [run, shutdown]) {
            expect(Exit.isFailure(exit) && Cause.pretty(exit.cause)).toContain(
              defect.message
            );
          }

          expect(
            (yield* harness.log).filter((event) => event.includes("failed to"))
          ).toHaveLength(failing === "engine" ? 1 : 0);
        })
    );
  }
});

describe("history", () => {
  it.effect("a query fails instead of hanging when the engine dies", () =>
    Effect.gen(function* () {
      const querying = yield* Deferred.make<boolean>();

      const harness = yield* makeRecorderHarness({
        query: Deferred.succeed(querying, true).pipe(
          Effect.andThen(Effect.never)
        ),
      });

      yield* harness.awaitStatus({ historyAvailability: "available" });

      const query = yield* harness.recorder
        .getRecordedActivitySummary(recordedActivityQuery)
        .pipe(Effect.forkChild);

      yield* Deferred.await(querying);
      yield* harness.crashEngine();

      expect(yield* Fiber.join(query).pipe(Effect.flip)).toMatchObject({
        reason: "queryCancelled",
      });
    })
  );

  it.effect(
    "history keeps working and recovers while capture is disabled",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeRecorderHarness({ captureEnabled: false });
        yield* harness.awaitStatus({ historyAvailability: "available" });
        yield* harness.recorder.getRecordedActivitySummary(
          recordedActivityQuery
        );

        yield* harness.crashEngine();
        yield* harness.awaitStatus({
          historyAvailability: "recordingEngineUnavailable",
        });
        yield* TestClock.adjust("1 minute");
        yield* harness.awaitStatus({ historyAvailability: "available" });
        yield* harness.recorder.getRecordedActivitySummary(
          recordedActivityQuery
        );

        expect(yield* harness.log).toStrictEqual([
          "engine opened",
          "engine closed",
          "engine opened",
        ]);
      })
  );
});
