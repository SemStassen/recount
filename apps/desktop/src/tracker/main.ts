import { NodeServices } from "@effect/platform-node";
import { Effect, Layer, Path } from "effect";
import { FetchHttpClient } from "effect/unstable/http";

import { createTrackerController } from "./controller.ts";
import { trackerDataDirectory } from "./paths.ts";
import { ScreenpipeSession } from "./screenpipe/session.ts";
import { makeTrackerStorage } from "./storage.ts";
import { makeTrackerServer } from "./transport.ts";

const waitForTerminationSignal = Effect.callback<boolean>((resume) => {
  const terminate = () => {
    resume(Effect.succeed(true));
  };
  process.once("SIGINT", terminate);
  process.once("SIGTERM", terminate);
  return Effect.sync(() => {
    process.removeListener("SIGINT", terminate);
    process.removeListener("SIGTERM", terminate);
  });
});

const dependencies = Layer.merge(NodeServices.layer, FetchHttpClient.layer);

const tracker = Effect.scoped(
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const dataDirectory = trackerDataDirectory(path);
    const executablePath =
      process.env.SCREENPIPE_EXECUTABLE ??
      path.join(
        process.cwd(),
        "resources",
        "screenpipe",
        process.platform,
        process.platform === "win32" ? "screenpipe.exe" : "screenpipe"
      );
    const storage = yield* makeTrackerStorage(dataDirectory);
    const server = yield* makeTrackerServer({
      dataDirectory,
      controller: createTrackerController({
        ...storage,
        makeSession: () =>
          ScreenpipeSession.layer({
            executablePath,
            dataDirectory: path.join(dataDirectory, "screenpipe"),
          }).pipe(Layer.provide(dependencies)),
      }),
    });
    yield* server.shutdownRequested.pipe(
      Effect.raceFirst(waitForTerminationSignal)
    );
  })
);

await Effect.runPromise(
  tracker.pipe(
    Effect.provide(dependencies),
    Effect.catchTag("desktop/TrackerAlreadyRunningError", () =>
      Effect.logInfo("[tracker] an instance is already running.")
    ),
    Effect.catchCause((cause) =>
      Effect.logError("[tracker] terminated unexpectedly.", cause)
    )
  )
);
process.exitCode = 0;
