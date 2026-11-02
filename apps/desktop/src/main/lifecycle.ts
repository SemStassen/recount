import { Cause, Effect, FiberSet } from "effect";
import { app, dialog, Menu } from "electron";

import { isOpenedAtLogin } from "./login-item.ts";
import { MainWindow } from "./main-window.ts";
import { Recorder } from "./recorder/recorder.ts";

const windowAllClosed = () => {
  /* Recount stays in the menu bar so capture continues. */
};

/** Runs the ready process: dashboard on demand, capture for the process lifetime. */
export const desktopLifecycle = Effect.gen(function* () {
  const run = yield* FiberSet.makeRuntime();
  const mainWindow = yield* MainWindow;
  const recorder = yield* Recorder;

  const openWindow = mainWindow.openOrFocus.pipe(
    Effect.catchCause((cause) =>
      Effect.gen(function* () {
        if (Cause.hasInterruptsOnly(cause)) {
          return;
        }

        yield* Effect.logError(
          "[desktop] Could not open the Recount window.",
          cause
        );
        yield* Effect.sync(() => {
          dialog.showErrorBox(
            "Recount could not start",
            "Could not open the Recount window."
          );
          app.quit();
        });
      })
    )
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
              run(mainWindow.close);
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

  if (!isOpenedAtLogin()) {
    open();
  }

  yield* recorder.run;
}).pipe(Effect.scoped);
