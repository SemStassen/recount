import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, Path } from "effect";

import { RecorderPreferenceStoreError } from "../../src/recorder/errors.ts";
import { RecorderPreferenceStore } from "../../src/recorder/preference-store.ts";
import { Recorder } from "../../src/recorder/recorder.ts";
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

    const recorderLayer = Recorder.layer({
      recoveryAttempts: 0,
      acquireSession: Effect.gen(function* () {
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            isStopped = true;
          })
        );

        return {
          getRecordedActivitySummary: () =>
            Effect.succeed(emptyRecordedActivitySummary),
          getRecordedActivityEvidence: (query: {
            start: number;
            end: number;
          }) => Effect.succeed({ ...query, observations: [] }),
          waitForExit: Effect.never,
        };
      }),
    }).pipe(Layer.provide(RecorderPreferenceStore.layer(directory)));

    yield* Effect.gen(function* () {
      const recorder = yield* Recorder;
      yield* recorder.start;
      expect((yield* recorder.getCaptureStatus).captureState).toBe("ready");
      // A directory at the destination makes the real atomic rename fail.
      yield* fs.remove(preferencesPath);
      yield* fs.makeDirectory(preferencesPath);

      const error = yield* recorder.setCaptureEnabled(false).pipe(Effect.flip);
      expect(error).toBeInstanceOf(RecorderPreferenceStoreError);
      expect(isStopped).toBe(true);
      expect((yield* recorder.getCaptureStatus).captureState).toBe("stopped");
    }).pipe(Effect.provide(recorderLayer));
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
);
