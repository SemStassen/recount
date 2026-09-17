import { NodeServices } from "@effect/platform-node";
import { Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { app, ipcMain } from "electron";

import { TrackerConnection } from "../connection/client.ts";
import { trackerDataDirectory } from "../connection/paths.ts";
import { DesktopIpc } from "./ipc.ts";
import { MainWindow } from "./main-window.ts";

const desktopCapabilities = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;

    return Layer.merge(
      MainWindow.layer,
      TrackerConnection.layer(
        trackerDataDirectory(path, app.getPath("appData"))
      )
    );
  })
).pipe(Layer.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer)));

export const DesktopLayer = DesktopIpc.layer(ipcMain).pipe(
  Layer.provideMerge(desktopCapabilities)
);
