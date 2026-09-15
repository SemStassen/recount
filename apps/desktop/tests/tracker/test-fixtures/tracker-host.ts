// A headless process harness; production singleton and OS integration belong to Electron.
import { NodeServices } from "@effect/platform-node";
import { Context, Effect, Layer, Path, Schema } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { TrackerCoordinator } from "../../../src/tracker/coordinator.ts";
import { TrackerPreferenceStore } from "../../../src/tracker/preference-store.ts";
import { TrackerRpcHandlersLayer } from "../../../src/tracker/rpc/handlers.ts";
import { TrackerServer } from "../../../src/tracker/rpc/server.ts";
import { TrackerShutdown } from "../../../src/tracker/rpc/shutdown.ts";
import { acquireScreenpipeSession } from "../../../src/tracker/screenpipe/session.ts";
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

    const coordinatorLayer = TrackerCoordinator.layer({
      acquireSession: acquireScreenpipeSession({
        executablePath,
        dataDirectory: path.join(dataDirectory, "screenpipe"),
      }).pipe(Effect.provide(dependencies)),
    }).pipe(
      Layer.provide(TrackerPreferenceStore.layer(dataDirectory)),
      Layer.provide(testAuthorization())
    );

    const server = yield* TrackerServer.layer(dataDirectory).pipe(
      Layer.provide(TrackerRpcHandlersLayer),
      Layer.provide(TrackerShutdown.layer),
      Layer.provide(coordinatorLayer),
      Layer.build,
      Effect.map((context) => Context.get(context, TrackerServer))
    );

    yield* server.shutdownRequested;
  }).pipe(Effect.scoped, Effect.provide(dependencies))
);
