import { expect, it } from "@effect/vitest";
import { Cause, Deferred, Effect, Exit, Fiber, Layer } from "effect";
import type { Context } from "effect";
import { TestClock } from "effect/testing";

import { RecorderPreferenceStore } from "../../src/main/recorder/preference-store.ts";
import { Recorder } from "../../src/main/recorder/recorder.ts";
import {
  RecordingEngineFailure,
  RecordingEngine,
} from "../../src/main/recorder/recording-engine.ts";
import type { RecordedActivityEvidenceQuery } from "../../src/main/recorder/recording-engine.ts";
import { recordedActivityQuery } from "../fixtures/recorded-activity-query.ts";
import { emptyRecordedActivitySummary } from "../fixtures/recorded-activity-summary.ts";

const queryOnlyRecorderLayer = (
  open: Context.Service.Shape<typeof RecordingEngine>["open"],
  options?: Parameters<typeof Recorder.layer>[0]
) =>
  Recorder.layer(options).pipe(
    Layer.provide(Layer.succeed(RecordingEngine, { open })),
    Layer.provide(
      Layer.succeed(RecorderPreferenceStore, {
        load: Effect.succeed({ captureEnabled: false }),
        save: () =>
          Effect.die(
            new Error("History recovery must not change capture intent")
          ),
      })
    )
  );

for (const phase of ["acquisition", "cleanup"] as const) {
  it.live(
    `preserves recording engine defects alongside an operational failure during ${phase}`,
    () =>
      Effect.gen(function* () {
        let opens = 0;
        const defect = new Error("recording engine release defect");

        const failure = Effect.fail(
          new RecordingEngineFailure({
            reason: "unavailable",
            cause: "fixture failed",
          })
        );

        const open = Effect.gen(function* () {
          opens += 1;

          if (phase === "cleanup") {
            yield* Effect.addFinalizer(() => Effect.die(defect));

            return yield* failure;
          }

          return yield* failure.pipe(Effect.ensuring(Effect.die(defect)));
        });

        const exit = yield* Effect.gen(function* () {
          const recorder = yield* Recorder;
          yield* recorder.run;
        }).pipe(
          Effect.provide(queryOnlyRecorderLayer(open)),
          Effect.timeout("1 second"),
          Effect.exit
        );

        expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);
        expect(Exit.isFailure(exit) && Cause.pretty(exit.cause)).toContain(
          defect.message
        );
        expect(opens).toBe(1);
      })
  );
}

it.effect(
  "joins the retiring recording engine before honoring a manual retry",
  () =>
    Effect.gen(function* () {
      const fail = yield* Deferred.make<boolean>();
      const retiring = yield* Deferred.make<boolean>();
      const release = yield* Deferred.make<boolean>();
      let opens = 0;
      let active = 0;
      let maximum = 0;

      const open = Effect.gen(function* () {
        opens += 1;
        active += 1;
        maximum = Math.max(maximum, active);
        const isFirst = opens === 1;
        yield* Effect.addFinalizer(() =>
          Effect.gen(function* () {
            if (isFirst) {
              yield* Deferred.succeed(retiring, true);
              yield* Deferred.await(release);
            }

            active -= 1;
          })
        );

        return {
          acquireCapture: () =>
            Effect.die(new Error("Capture must remain disabled")),
          getRecordedActivitySummary: () =>
            Effect.succeed(emptyRecordedActivitySummary),
          getRecordedActivityEvidence: (query: RecordedActivityEvidenceQuery) =>
            Effect.succeed({ ...query, observations: [] }),
          waitForFailure: isFirst
            ? Deferred.await(fail).pipe(
                Effect.andThen(
                  Effect.fail(
                    new RecordingEngineFailure({
                      reason: "processExited",
                      cause: "lost",
                    })
                  )
                )
              )
            : Effect.never,
        };
      });

      yield* Effect.gen(function* () {
        const recorder = yield* Recorder;
        yield* recorder.run.pipe(Effect.forkScoped);
        yield* TestClock.adjust("0 millis");
        yield* Deferred.succeed(fail, true);
        yield* Deferred.await(retiring);
        expect((yield* recorder.getCaptureStatus).historyAvailability).toBe(
          "recordingEngineUnavailable"
        );
        yield* recorder.retryCapture;
        yield* TestClock.adjust("0 millis");
        const opensBeforeRelease = opens;
        yield* Deferred.succeed(release, true);
        yield* recorder.getCaptureStatus.pipe(
          Effect.repeat({
            until: (status) => status.historyAvailability === "available",
          })
        );
        expect(opensBeforeRelease).toBe(1);
        expect(opens).toBe(2);
        expect(maximum).toBe(1);
        expect(
          yield* recorder.getRecordedActivitySummary(recordedActivityQuery)
        ).toStrictEqual(emptyRecordedActivitySummary);
      }).pipe(
        Effect.provide(queryOnlyRecorderLayer(open, { recoveryAttempts: 0 }))
      );
    })
);

it.effect("cancels recording engine recovery on shutdown", () =>
  Effect.gen(function* () {
    let opens = 0;

    const open = Effect.suspend(() => {
      opens += 1;

      return Effect.fail(
        new RecordingEngineFailure({
          reason: "spawnFailed",
          cause: "fixture failed",
        })
      );
    });

    yield* Effect.gen(function* () {
      const recorder = yield* Recorder;
      yield* recorder.run.pipe(Effect.forkScoped);
      yield* TestClock.adjust("0 millis");
      expect(opens).toBe(1);
      yield* recorder.shutdown;
      yield* TestClock.adjust("1 minute");
      expect(opens).toBe(1);
      expect((yield* recorder.getCaptureStatus).historyAvailability).toBe(
        "recordingEngineUnavailable"
      );
    }).pipe(Effect.provide(queryOnlyRecorderLayer(open)));
  })
);

it.live(
  "observes recording engine cleanup defects when shutdown interrupts acquisition",
  () =>
    Effect.gen(function* () {
      const entered = yield* Deferred.make<boolean>();
      let stopped: Exit.Exit<void> | undefined;

      const open = Effect.gen(function* () {
        yield* Effect.addFinalizer(() =>
          Effect.die(new Error("interrupted recording engine cleanup defect"))
        );
        yield* Deferred.succeed(entered, true);

        return yield* Effect.never;
      });

      // Scope closure repeats the cached shutdown result. Observe it separately
      // from the explicit shutdown call so neither can silently discard cleanup.
      const closed = yield* Effect.gen(function* () {
        const recorder = yield* Recorder;
        yield* recorder.run.pipe(Effect.forkScoped);
        yield* Deferred.await(entered);
        stopped = yield* recorder.shutdown.pipe(Effect.exit);
      }).pipe(
        Effect.provide(queryOnlyRecorderLayer(open)),
        Effect.timeout("1 second"),
        Effect.exit
      );

      expect(
        stopped && Exit.isFailure(stopped) && Cause.hasDies(stopped.cause)
      ).toBe(true);
      expect(Exit.isFailure(closed) && Cause.pretty(closed.cause)).toContain(
        "interrupted recording engine cleanup defect"
      );
    })
);

it.effect(
  "recovers the query service while capture is disabled and cancels only its lost queries",
  () =>
    Effect.gen(function* () {
      let opens = 0;
      let closes = 0;
      const lost = yield* Deferred.make<boolean>();
      const queryEntered = yield* Deferred.make<boolean>();

      yield* Effect.gen(function* () {
        const recorder = yield* Recorder;
        yield* recorder.run.pipe(Effect.forkScoped);
        yield* TestClock.adjust("0 millis");
        expect(opens).toBe(1);
        yield* TestClock.adjust("1 second");
        yield* recorder.getCaptureStatus.pipe(
          Effect.repeat({
            until: (status) => status.historyAvailability === "available",
          })
        );
        expect(opens).toBe(2);

        const query = yield* recorder
          .getRecordedActivitySummary(recordedActivityQuery)
          .pipe(Effect.forkChild);

        yield* Deferred.await(queryEntered);
        yield* Deferred.succeed(lost, true);
        expect(yield* Fiber.join(query).pipe(Effect.flip)).toMatchObject({
          reason: "queryCancelled",
        });
        yield* TestClock.adjust("1 minute");
        expect(opens).toBe(2);
        expect((yield* recorder.getCaptureStatus).historyAvailability).toBe(
          "recordingEngineUnavailable"
        );
        yield* recorder.retryCapture;
        yield* recorder.getCaptureStatus.pipe(
          Effect.repeat({
            until: (status) => status.historyAvailability === "available",
          })
        );
        expect(opens).toBe(3);
        expect(yield* recorder.getCaptureStatus).toMatchObject({
          captureEnabled: false,
          capture: { phase: "stopped" },
          historyAvailability: "available",
        });
        yield* recorder.shutdown;
        expect(closes).toBe(2);
      }).pipe(
        Effect.provide(
          Recorder.layer({ recoveryAttempts: 1 }).pipe(
            Layer.provide(
              Layer.merge(
                Layer.succeed(RecorderPreferenceStore, {
                  load: Effect.succeed({ captureEnabled: false }),
                  save: () =>
                    Effect.die(
                      new Error(
                        "History recovery must not change capture intent"
                      )
                    ),
                }),
                Layer.succeed(RecordingEngine, {
                  open: Effect.gen(function* () {
                    opens += 1;

                    if (opens === 1) {
                      return yield* new RecordingEngineFailure({
                        reason: "spawnFailed",
                        cause: "fixture startup failure",
                      });
                    }

                    yield* Effect.addFinalizer(() =>
                      Effect.sync(() => {
                        closes += 1;
                      })
                    );

                    return {
                      acquireCapture: () =>
                        Effect.die(
                          new Error(
                            "Disabled history must never acquire capture"
                          )
                        ),
                      getRecordedActivitySummary: () =>
                        Deferred.succeed(queryEntered, true).pipe(
                          Effect.andThen(Effect.never)
                        ),
                      getRecordedActivityEvidence: (
                        query: RecordedActivityEvidenceQuery
                      ) => Effect.succeed({ ...query, observations: [] }),
                      waitForFailure:
                        opens === 2
                          ? Deferred.await(lost).pipe(
                              Effect.andThen(
                                Effect.fail(
                                  new RecordingEngineFailure({
                                    reason: "processExited",
                                    exitCode: 1,
                                    cause: "fixture crashed",
                                  })
                                )
                              )
                            )
                          : Effect.never,
                    };
                  }),
                })
              )
            )
          )
        )
      );
    })
);
