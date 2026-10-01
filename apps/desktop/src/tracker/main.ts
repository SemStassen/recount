import nodePath from "node:path";

import { Deferred, Effect, Exit } from "effect";
import { app } from "electron";

import { TrackerLayer } from "./composition.ts";
import { TrackerServer } from "./rpc/server.ts";

app.setName("Recount Tracker");

// Separate Electron profiles give tracker and dashboard independent singleton locks.
app.setPath(
  "userData",
  process.env.RECOUNT_DESKTOP_DATA_DIR === undefined
    ? nodePath.join(app.getPath("appData"), "Recount Tracker")
    : nodePath.join(process.env.RECOUNT_DESKTOP_DATA_DIR, "electron-profile")
);

const singleton = app.requestSingleInstanceLock();

if (singleton) {
  const stopping = Deferred.makeUnsafe<boolean>();

  const quit = (event: Electron.Event) => {
    event.preventDefault();
    Effect.runSync(Deferred.succeed(stopping, true));
  };

  const terminate = () => {
    Effect.runSync(Deferred.succeed(stopping, true));
  };

  app.on("before-quit", quit);
  app.on("window-all-closed", () => {
    /* The tracker intentionally has no window. */
  });
  process.on("SIGTERM", terminate);
  process.on("SIGINT", terminate);

  const program = Effect.gen(function* () {
    yield* Effect.tryPromise(async () => {
      await app.whenReady();
    });

    app.dock?.hide();
    yield* Effect.gen(function* () {
      const server = yield* TrackerServer;
      yield* server.shutdownRequested.pipe(
        Effect.raceFirst(Deferred.await(stopping))
      );
    }).pipe(Effect.provide(TrackerLayer));
  }).pipe(Effect.scoped);

  Effect.runFork(
    program.pipe(
      Effect.exit,
      Effect.flatMap((exit) =>
        Effect.gen(function* () {
          const failed = Exit.isFailure(exit);

          if (failed) {
            yield* Effect.logError(
              "[tracker] terminated unexpectedly",
              exit.cause
            );
          }

          app.removeListener("before-quit", quit);
          app.exit(failed ? 1 : 0);
        })
      )
    )
  );
} else {
  app.exit(0);
}
