import { Config, Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/http";
import { app } from "electron";

import { recorderDataDirectory } from "../shared/paths.ts";
import { RecorderPowerEventsLayer } from "./power-events.ts";
import { RecorderPreferenceStore } from "./preference-store.ts";
import { Recorder } from "./recorder.ts";
import { RecordingEngineDiagnostics } from "./recording-engine-diagnostics.ts";
import { RecorderRpcHandlersLayer } from "./rpc/handlers.ts";
import { recorderServerLayer } from "./rpc/server.ts";
import {
  checkScreenCaptureAccess,
  requestScreenCaptureAccess,
} from "./screen-capture-access.ts";
import { screenpipeExecutablePath } from "./screenpipe/process.ts";
import { recordingEngineScreenpipeLayer } from "./screenpipe/session.ts";
import { RecorderTrayLayer } from "./tray.ts";
import { RecorderUpdater } from "./updater.ts";

export const RecorderLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = yield* recorderDataDirectory(app.getPath("appData"));

    const resourcesDirectory = app.isPackaged
      ? process.resourcesPath
      : path.join(app.getAppPath(), "resources");

    const executablePath = yield* Config.String("SCREENPIPE_EXECUTABLE").pipe(
      Config.withDefault(screenpipeExecutablePath(path, resourcesDirectory))
    );

    const storage = RecorderPreferenceStore.layer(dataDirectory);

    const recorder = Recorder.layer().pipe(
      Layer.provide(storage),
      Layer.provide(
        recordingEngineScreenpipeLayer(
          {
            executablePath,
            dataDirectory: path.join(dataDirectory, "screenpipe"),
            searchPath:
              app.isPackaged && process.platform === "darwin"
                ? `${path.join(resourcesDirectory, "screenpipe/darwin")}:/usr/bin:/bin:/usr/sbin:/sbin`
                : undefined,
          },
          (access) =>
            access === "request"
              ? requestScreenCaptureAccess
              : checkScreenCaptureAccess
        ).pipe(Layer.provide(RecordingEngineDiagnostics.layer(dataDirectory)))
      )
    );

    const server = recorderServerLayer(dataDirectory).pipe(
      Layer.provide(RecorderRpcHandlersLayer)
    );

    return Layer.mergeAll(
      server,
      RecorderTrayLayer.pipe(Layer.provide(RecorderUpdater.layer)),
      RecorderPowerEventsLayer
    ).pipe(Layer.provideMerge(recorder));
  })
).pipe(Layer.provide(FetchHttpClient.layer));
