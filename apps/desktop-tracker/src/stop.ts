import { NodeServices } from "@effect/platform-node";
import { Context, Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { trackerDataDirectory } from "./paths.ts";
import { TrackerConnection } from "./transport.ts";

try {
  await Effect.runPromise(
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const context = yield* Layer.build(
        TrackerConnection.layer(trackerDataDirectory(path))
      );
      const connection = Context.get(context, TrackerConnection);
      yield* connection.call({ method: "shutdown", payload: {} });
      yield* Effect.logInfo("[tracker] complete stop requested.");
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
    )
  );
} catch (error) {
  console.error("Could not stop the Recount tracker.", error);
  process.exitCode = 1;
}
