import { Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { app, ipcMain } from "electron";

import { recorderDataDirectory } from "../../shared/paths.ts";
import { RecorderConnection } from "../../shared/recorder-connection/client.ts";
import { MainWindow } from "./main-window.ts";
import { ApplicationIpcLayer } from "./register-ipc.ts";
import { WorkSuggestionHost } from "./work-suggestions/host.ts";

export const ApplicationLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = yield* recorderDataDirectory(app.getPath("appData"));

    return ApplicationIpcLayer(ipcMain).pipe(
      Layer.provide(
        WorkSuggestionHost.layer(
          app.isPackaged
            ? path.join(
                process.resourcesPath,
                "work-classifier",
                "recount-work-classifier"
              )
            : path.join(
                app.getAppPath(),
                "resources",
                "work-classifier",
                "recount-work-classifier"
              )
        )
      ),
      Layer.provideMerge(MainWindow.layer),
      Layer.provideMerge(RecorderConnection.layer(dataDirectory))
    );
  })
).pipe(Layer.provide(FetchHttpClient.layer));
