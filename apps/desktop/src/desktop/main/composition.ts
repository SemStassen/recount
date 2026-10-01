import { NodeServices } from "@effect/platform-node";
import { Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { app, ipcMain } from "electron";

import { trackerDataDirectory } from "../../shared/paths.ts";
import { TrackerConnection } from "../../shared/tracker-connection/client.ts";
import { MainWindow } from "./main-window.ts";
import { DesktopIpcLayer } from "./register-ipc.ts";

export const DesktopLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = trackerDataDirectory(path, app.getPath("appData"));

    return DesktopIpcLayer(ipcMain).pipe(
      Layer.provideMerge(MainWindow.layer),
      Layer.provideMerge(TrackerConnection.layer(dataDirectory))
    );
  })
).pipe(Layer.provide(NodeServices.layer), Layer.provide(FetchHttpClient.layer));
