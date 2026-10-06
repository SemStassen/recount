import { Cause, Deferred, Effect, FiberSet } from "effect";
import { app, dialog } from "electron";

import { MainWindow } from "./main-window.ts";

const failed = (message: string) => (cause: Cause.Cause<unknown>) =>
  Effect.gen(function* () {
    if (Cause.hasInterruptsOnly(cause)) {
      return;
    }

    yield* Effect.logError(`[application] ${message}`, cause);
    yield* Effect.sync(() => {
      dialog.showErrorBox("Recount could not start", message);
      app.quit();
    });
  });

const windowAllClosed = () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
};

/** Runs the ready-to-quit workflow inside the application main process’s resource scope. */
export const applicationLifecycle = Effect.gen(function* () {
  const run = yield* FiberSet.makeRuntime();
  const window = yield* MainWindow;

  const openWindow = () =>
    window.openOrFocus.pipe(
      Effect.catchCause(failed("Could not open the Recount window."))
    );

  const quitting = yield* Deferred.make<boolean>();
  let isStopping = false;

  const beforeQuit = (event: Electron.Event) => {
    event.preventDefault();

    if (!isStopping) {
      isStopping = true;
      Deferred.doneUnsafe(quitting, Effect.succeed(true));
    }
  };

  const activate = () => {
    if (isStopping) {
      return;
    }

    run(openWindow());
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      app.on("before-quit", beforeQuit);
      app.on("window-all-closed", windowAllClosed);
      app.on("activate", activate);
    }),
    () =>
      Effect.sync(() => {
        app.removeListener("before-quit", beforeQuit);
        app.removeListener("window-all-closed", windowAllClosed);
        app.removeListener("activate", activate);
      })
  );

  yield* Effect.gen(function* () {
    yield* Effect.tryPromise(async () => {
      await app.whenReady();
    });

    if (!isStopping) {
      yield* openWindow();
    }
  }).pipe(
    Effect.catchCause(failed("Could not start the Recount desktop app.")),
    Effect.forkScoped
  );

  yield* Deferred.await(quitting);
});
