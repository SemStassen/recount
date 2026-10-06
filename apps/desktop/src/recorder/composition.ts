import {
  Config,
  ConfigProvider,
  Context,
  Effect,
  FileSystem,
  Layer,
  Path,
} from "effect";
import { FetchHttpClient, HttpClient } from "effect/unstable/http";
import { ChildProcessSpawner } from "effect/unstable/process";
import { app, powerMonitor } from "electron";

import { recorderDataDirectory } from "../shared/paths.ts";
import { RecorderPowerEventsLayer } from "./power-events.ts";
import { RecorderPreferenceStore } from "./preference-store.ts";
import { Recorder } from "./recorder.ts";
import { RecorderRpcHandlersLayer } from "./rpc/handlers.ts";
import { RecorderServerLayer } from "./rpc/server.ts";
import { acquireScreenpipeSession } from "./screenpipe/session.ts";
import { RecorderTrayLayer } from "./tray.ts";

export const RecorderLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = yield* recorderDataDirectory(app.getPath("appData"));

    const sessionContext = (yield* Effect.context<
      | FileSystem.FileSystem
      | HttpClient.HttpClient
      | ChildProcessSpawner.ChildProcessSpawner
    >()).pipe(
      Context.pick(
        FileSystem.FileSystem,
        HttpClient.HttpClient,
        ChildProcessSpawner.ChildProcessSpawner,
        ConfigProvider.ConfigProvider
      )
    );

    const executablePath = yield* Config.string("SCREENPIPE_EXECUTABLE").pipe(
      Config.withDefault(
        path.join(
          app.isPackaged
            ? process.resourcesPath
            : path.join(app.getAppPath(), "resources"),
          "screenpipe",
          process.platform,
          process.platform === "win32" ? "screenpipe.exe" : "screenpipe"
        )
      )
    );

    const storage = RecorderPreferenceStore.layer(dataDirectory);

    const recorder = Recorder.layer({
      initiallyLocked: powerMonitor.getSystemIdleState(1) === "locked",
      acquireSession: acquireScreenpipeSession({
        executablePath,
        dataDirectory: path.join(dataDirectory, "screenpipe"),
      }).pipe(Effect.provideContext(sessionContext)),
    }).pipe(Layer.provide(storage));

    const server = RecorderServerLayer(dataDirectory).pipe(
      Layer.provide(RecorderRpcHandlersLayer)
    );

    return Layer.mergeAll(
      server,
      RecorderTrayLayer,
      RecorderPowerEventsLayer
    ).pipe(Layer.provide(recorder));
  })
).pipe(Layer.provide(FetchHttpClient.layer));
