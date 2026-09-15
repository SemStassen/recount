// A headless process harness; production singleton and OS integration belong to Electron.
import { NodeServices } from "@effect/platform-node";
import { Context, Effect, Layer, Path, Schema } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { TrackerCapture } from "../../../src/tracker/capture.ts";
import { TrackerRpcHandlersLayer } from "../../../src/tracker/rpc/handlers.ts";
import { TrackerServer } from "../../../src/tracker/rpc/server.ts";
import { TrackerShutdown } from "../../../src/tracker/rpc/shutdown.ts";
import { ScreenpipeSession } from "../../../src/tracker/screenpipe/session.ts";
import { TrackerStateStore } from "../../../src/tracker/state-store.ts";
import { testAuthorization } from "./authorization.ts";

const dependencies = Layer.merge(NodeServices.layer, FetchHttpClient.layer);
await Effect.runPromise(
  Effect.gen(function* () {
    const dataDirectory = Schema.decodeUnknownSync(Schema.String)(
      process.env.RECOUNT_DESKTOP_DATA_DIR
    );
    const executablePath = Schema.decodeUnknownSync(Schema.String)(
      process.env.SCREENPIPE_EXECUTABLE
    );
    const path = yield* Path.Path;
    const captureLayer = TrackerCapture.layer({
      makeSession: () =>
        ScreenpipeSession.layer({
          executablePath,
          dataDirectory: path.join(dataDirectory, "screenpipe"),
        }).pipe(Layer.provide(dependencies)),
    }).pipe(
      Layer.provide(TrackerStateStore.layer(dataDirectory)),
      Layer.provide(testAuthorization())
    );
    const server = yield* TrackerServer.layer(dataDirectory).pipe(
      Layer.provide(TrackerRpcHandlersLayer),
      Layer.provide(TrackerShutdown.layer),
      Layer.provide(captureLayer),
      Layer.build,
      Effect.map((context) => Context.get(context, TrackerServer))
    );
    yield* server.shutdownRequested;
  }).pipe(Effect.scoped, Effect.provide(dependencies))
);
