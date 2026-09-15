import { Cause, Deferred, Effect } from "effect";
import { app, dialog } from "electron";

import { DesktopIpc } from "./ipc.ts";
import { MainWindow } from "./main-window.ts";

const failed = (message: string) => (cause: Cause.Cause<unknown>) =>
  Effect.gen(function* () {
    if (Cause.hasInterruptsOnly(cause)) {
      return;
    }

    yield* Effect.logError(`[desktop] ${message}`, cause);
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

/** Runs the ready-to-quit workflow inside the dashboard's resource scope. */
export const dashboardLifecycle = Effect.gen(function* () {
  const scope = yield* Effect.scope;
  const window = yield* MainWindow;
  const ipc = yield* DesktopIpc;

  const openWindow = () =>
    window.open.pipe(
      Effect.catchCause(failed("Could not open the Recount window."))
    );

  const quitting = yield* Deferred.make<boolean>();
  let stopping = false;

  const beforeQuit = (event: Electron.Event) => {
    event.preventDefault();

    if (!stopping) {
      stopping = true;
      Effect.runSync(Deferred.succeed(quitting, true));
    }
  };

  const activate = () => {
    if (!stopping) {
      Effect.runFork(
        Effect.gen(function* () {
          if (!(yield* window.hasWindow)) {
            yield* openWindow();
          }
        }).pipe(Effect.forkIn(scope))
      );
    }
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

    if (!stopping) {
      yield* openWindow();
    }
  }).pipe(
    Effect.catchCause(failed("Could not start the Recount dashboard.")),
    Effect.forkScoped
  );

  yield* Deferred.await(quitting);
  yield* ipc.stop;
});
