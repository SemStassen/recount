// A headless process harness; production singleton and OS integration belong to Electron.
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Context, Config, Deferred, Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/http";

import { RecorderPreferenceStore } from "../../../src/recorder/preference-store.ts";
import { Recorder } from "../../../src/recorder/recorder.ts";
import { RecordingEngineDiagnostics } from "../../../src/recorder/recording-engine-diagnostics.ts";
import { RecorderRpcHandlersLayer } from "../../../src/recorder/rpc/handlers.ts";
import { recorderServerLayer } from "../../../src/recorder/rpc/server.ts";
import { recordingEngineScreenpipeLayer } from "../../../src/recorder/screenpipe/session.ts";

const dependencies = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

await Effect.runPromise(
  Effect.gen(function* () {
    const stopping = yield* Deferred.make<boolean>();

    const terminate = () => {
      Deferred.doneUnsafe(stopping, Effect.succeed(true));
    };

    yield* Effect.acquireRelease(
      Effect.sync(() => {
        process.on("SIGTERM", terminate);
        process.on("SIGINT", terminate);
      }),
      () =>
        Effect.sync(() => {
          process.removeListener("SIGTERM", terminate);
          process.removeListener("SIGINT", terminate);
        })
    );

    const dataDirectory = yield* Config.String("RECOUNT_DESKTOP_DATA_DIR");

    const executablePath = yield* Config.String("SCREENPIPE_EXECUTABLE");

    const path = yield* Path.Path;

    const recorderLayer = Recorder.layer().pipe(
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

    const context = yield* recorderServerLayer(dataDirectory).pipe(
      Layer.provide(RecorderRpcHandlersLayer),
      Layer.provideMerge(recorderLayer),
      Layer.build
    );

    yield* Context.get(context, Recorder).run.pipe(
      Effect.raceFirst(Deferred.await(stopping))
    );
  }).pipe(Effect.scoped, Effect.provide(dependencies))
);
