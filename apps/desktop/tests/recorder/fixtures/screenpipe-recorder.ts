import { Config, Effect, Layer, Path } from "effect";

import { RecorderPreferenceStore } from "../../../src/recorder/preference-store.ts";
import { Recorder } from "../../../src/recorder/recorder.ts";
import { RecordingEngineDiagnostics } from "../../../src/recorder/recording-engine-diagnostics.ts";
import { recordingEngineScreenpipeLayer } from "../../../src/recorder/screenpipe/session.ts";

/** The production Recorder over a configured engine executable, without Electron consent checks. */
export const screenpipeRecorderLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = yield* Config.String("RECOUNT_DESKTOP_DATA_DIR");
    const executablePath = yield* Config.String("SCREENPIPE_EXECUTABLE");

    return Recorder.layer().pipe(
      Layer.provide(
        recordingEngineScreenpipeLayer(
          {
            executablePath,
            dataDirectory: path.join(dataDirectory, "screenpipe"),
          },
          () => Effect.void
        ).pipe(Layer.provide(RecordingEngineDiagnostics.layer(dataDirectory)))
      ),
      Layer.provide(RecorderPreferenceStore.layer(dataDirectory))
    );
  })
);
