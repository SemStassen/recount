import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { Deferred, Effect, FileSystem, Layer, Path } from "effect";

import { RecorderPreferenceStoreError } from "../../src/main/recorder/errors.ts";
import { RecorderPreferenceStore } from "../../src/main/recorder/preference-store.ts";
import { Recorder } from "../../src/main/recorder/recorder.ts";
import { RecordingEngine } from "../../src/main/recorder/recording-engine.ts";
import { emptyRecordedActivitySummary } from "../fixtures/recorded-activity-summary.ts";

it.live("stops capture even when disabling cannot be persisted", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fs.makeTempDirectoryScoped();
    const preferencesPath = path.join(directory, "recorder-preferences.json");
    yield* fs.writeFileString(
      preferencesPath,
      JSON.stringify({ captureEnabled: true })
    );

    let isStopped = false;
    const acquired = yield* Deferred.make<boolean>();

    const recorderLayer = Recorder.layer({ recoveryAttempts: 0 }).pipe(
      Layer.provide(
        Layer.succeed(RecordingEngine, {
          open: Effect.succeed({
            acquireCapture: () =>
              Effect.gen(function* () {
                yield* Effect.addFinalizer(() =>
                  Effect.sync(() => {
                    isStopped = true;
                  })
                );

                yield* Deferred.succeed(acquired, true);

                return { waitForFailure: Effect.never };
              }),
            getRecordedActivitySummary: () =>
              Effect.succeed(emptyRecordedActivitySummary),
            getRecordedActivityEvidence: (query: {
              start: number;
              end: number;
            }) => Effect.succeed({ ...query, observations: [] }),
            waitForFailure: Effect.never,
          }),
        })
      ),
      Layer.provide(RecorderPreferenceStore.layer(directory))
    );

    yield* Effect.gen(function* () {
      const recorder = yield* Recorder;
      yield* recorder.run.pipe(Effect.forkScoped);
      yield* Deferred.await(acquired);
      expect((yield* recorder.getCaptureStatus).captureEnabled).toBe(true);
      // A directory at the destination makes the real atomic rename fail.
      yield* fs.remove(preferencesPath);
      yield* fs.makeDirectory(preferencesPath);

      const error = yield* recorder.setCaptureEnabled(false).pipe(Effect.flip);
      expect(error).toBeInstanceOf(RecorderPreferenceStoreError);
      expect(isStopped).toBe(true);
      expect((yield* recorder.getCaptureStatus).capture.phase).toBe("stopped");
    }).pipe(Effect.provide(recorderLayer));
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
);
