import { expect, it } from "@effect/vitest";
import { Deferred, Effect, Fiber, Layer } from "effect";
import { TestClock } from "effect/testing";

import {
  CollectorFailure,
  CollectorSessionSource,
} from "../../src/recorder/collector-session.ts";
import { RecorderPreferenceStore } from "../../src/recorder/preference-store.ts";
import { Recorder } from "../../src/recorder/recorder.ts";
import type { RecordedActivityEvidenceQuery } from "../../src/shared/recorded-activity-contracts.ts";
import { recordedActivityQuery } from "../fixtures/recorded-activity-query.ts";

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
          "collectorUnavailable"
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
          captureState: "stopped",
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
                      "History recovery must not change capture intent"
                    ),
                }),
                Layer.succeed(CollectorSessionSource, {
                  open: Effect.gen(function* () {
                    opens += 1;

                    if (opens === 1) {
                      return yield* new CollectorFailure({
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
                          "Disabled history must never acquire capture"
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
                                  new CollectorFailure({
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
