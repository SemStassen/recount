import nodePath from "node:path";

import { NodeServices } from "@effect/platform-node";
import { Config, Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { app, powerMonitor } from "electron";

import { trackerDataDirectory } from "../shared/paths.ts";
import { TrackerPowerEventsLayer } from "./power-events.ts";
import { TrackerPreferenceStore } from "./preference-store.ts";
import { TrackerRpcHandlersLayer } from "./rpc/handlers.ts";
import { TrackerServer } from "./rpc/server.ts";
import { RpcShutdown } from "./rpc/shutdown.ts";
import { acquireScreenpipeSession } from "./screenpipe/session.ts";
import { Tracker } from "./tracker.ts";
import { TrackerTrayLayer } from "./tray.ts";

const platform = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

export const TrackerLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = trackerDataDirectory(path, app.getPath("appData"));

    const executablePath = yield* Config.string("SCREENPIPE_EXECUTABLE").pipe(
      Config.withDefault(
        nodePath.join(
          app.isPackaged
            ? process.resourcesPath
            : nodePath.join(app.getAppPath(), "resources"),
          "screenpipe",
          process.platform,
          process.platform === "win32" ? "screenpipe.exe" : "screenpipe"
        )
      )
    );

    const storage = TrackerPreferenceStore.layer(dataDirectory);

    const tracker = Tracker.layer({
      initiallyLocked: powerMonitor.getSystemIdleState(1) === "locked",
      acquireSession: acquireScreenpipeSession({
        executablePath,
        dataDirectory: path.join(dataDirectory, "screenpipe"),
      }).pipe(Effect.provide(platform)),
    }).pipe(Layer.provide(storage));

    const server = TrackerServer.layer(dataDirectory).pipe(
      Layer.provide(TrackerRpcHandlersLayer)
    );

    return Layer.mergeAll(
      server,
      TrackerTrayLayer,
      TrackerPowerEventsLayer
    ).pipe(Layer.provide(RpcShutdown.layer), Layer.provide(tracker));
  })
).pipe(Layer.provide(platform));
