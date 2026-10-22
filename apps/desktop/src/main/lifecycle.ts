import { Cause, Effect, FiberSet } from "effect";
import { app, dialog, Menu } from "electron";

import { Recorder } from "../recorder/recorder.ts";
import { isOpenedAtLogin } from "./login-item.ts";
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
  /* Recount stays in the menu bar so capture continues. */
};

/** Runs the ready process: dashboard on demand, capture for the process lifetime. */
export const desktopLifecycle = Effect.gen(function* () {
  const run = yield* FiberSet.makeRuntime();
  const window = yield* MainWindow;
  const recorder = yield* Recorder;

  const openWindow = window.openOrFocus.pipe(
    Effect.catchCause(failed("Could not open the Recount window."))
  );

  const open = () => {
    run(openWindow);
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      app.on("window-all-closed", windowAllClosed);
      app.on("activate", open);
      app.on("second-instance", open);
    }),
    () =>
      Effect.sync(() => {
        app.removeListener("window-all-closed", windowAllClosed);
        app.removeListener("activate", open);
        app.removeListener("second-instance", open);
      })
  );

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Recount",
        submenu: [
          {
            label: "Screen Capture continues when the dashboard closes",
            enabled: false,
          },
          { type: "separator" },
          {
            label: "Quit Dashboard",
            accelerator: "CommandOrControl+Q",
            click: () => {
              run(window.close);
            },
          },
          {
            label: "Quit Recount",
            click: () => {
              app.quit();
            },
          },
        ],
      },
      { role: "editMenu" },
      { role: "viewMenu" },
      { role: "windowMenu" },
    ])
  );

  if (isOpenedAtLogin()) {
    app.dock?.hide();
  } else {
    open();
  }

  yield* recorder.run;
}).pipe(Effect.scoped);
