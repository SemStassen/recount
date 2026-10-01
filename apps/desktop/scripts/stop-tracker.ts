import { NodeRuntime, NodeServices } from "@effect/platform-node";
import { Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { trackerDataDirectory } from "../src/shared/paths.ts";
import { TrackerConnection } from "../src/shared/tracker-connection/client.ts";

const connectionLayer = Layer.unwrap(
  Effect.gen(function* () {
    const path = yield* Path.Path;

    return TrackerConnection.layer(trackerDataDirectory(path));
  })
).pipe(Layer.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer)));

const program = Effect.gen(function* () {
  const connection = yield* TrackerConnection;
  yield* connection.shutdown();
  yield* Effect.logInfo("[tracker] complete stop requested.");
}).pipe(Effect.provide(connectionLayer));

NodeRuntime.runMain(program);
