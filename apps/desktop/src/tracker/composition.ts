import nodePath from "node:path";

import { NodeServices } from "@effect/platform-node";
import { Effect, Layer, Path, Schema } from "effect";
import { FetchHttpClient } from "effect/unstable/http";
import { app, powerMonitor } from "electron";

import { trackerDataDirectory } from "../connection/paths.ts";
import { TrackerCoordinator } from "./coordinator.ts";
import { TrackerCredentials } from "./credentials.ts";
import { TrackerPowerEventsLayer } from "./power-events.ts";
import { TrackerPreferenceStore } from "./preference-store.ts";
import { TrackerRpcHandlersLayer } from "./rpc/handlers.ts";
import { TrackerServer } from "./rpc/server.ts";
import { TrackerShutdown } from "./rpc/shutdown.ts";
import { acquireScreenpipeSession } from "./screenpipe/session.ts";
import { TrackerTrayLayer } from "./tray.ts";

const platform = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

export const TrackerLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = trackerDataDirectory(path, app.getPath("appData"));

    const executablePath =
      process.env.SCREENPIPE_EXECUTABLE ??
      nodePath.join(
        app.isPackaged
          ? process.resourcesPath
          : nodePath.join(app.getAppPath(), "resources"),
        "screenpipe",
        process.platform,
        process.platform === "win32" ? "screenpipe.exe" : "screenpipe"
      );

    const serverUrl = Schema.decodeUnknownSync(Schema.String)(
      process.env.RECOUNT_SERVER_URL ?? import.meta.env.VITE_SERVER_URL
    );

    const storage = TrackerPreferenceStore.layer(dataDirectory);

    const coordinator = TrackerCoordinator.layer({
      initiallyLocked: powerMonitor.getSystemIdleState(1) === "locked",
      acquireSession: acquireScreenpipeSession({
        executablePath,
        dataDirectory: path.join(dataDirectory, "screenpipe"),
      }).pipe(Effect.provide(platform)),
    }).pipe(
      Layer.provide(storage),
      Layer.provide(
        TrackerCredentials.layer(
          path.join(dataDirectory, "session.enc"),
          serverUrl
        )
      )
    );

    const server = TrackerServer.layer(dataDirectory).pipe(
      Layer.provide(TrackerRpcHandlersLayer)
    );

    return Layer.mergeAll(
      server,
      TrackerTrayLayer,
      TrackerPowerEventsLayer
    ).pipe(Layer.provide(TrackerShutdown.layer), Layer.provide(coordinator));
  })
).pipe(Layer.provide(platform));
