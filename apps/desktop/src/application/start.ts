import { Effect, FiberSet } from "effect";
import type { ChildProcessSpawner } from "effect/process";
import { app, Menu } from "electron";

import {
  isApplicationQuitRequested,
  launchRecorder,
} from "../shared/application-process.ts";
import { ApplicationLayer } from "./main/composition.ts";
import { applicationLifecycle } from "./main/lifecycle.ts";

export const startApplication = Effect.fn("desktop/startApplication")(
  function* () {
    const run =
      yield* FiberSet.makeRuntime<ChildProcessSpawner.ChildProcessSpawner>();

    const ready = () => {
      run(
        Effect.sync(() => {
          Menu.setApplicationMenu(
            Menu.buildFromTemplate([
              {
                label: "Recount",
                submenu: [
                  {
                    label: "Screen Capture continues when the dashboard closes",
                    enabled: false,
                  },
                  {
                    label: "Quit Dashboard",
                    accelerator: "CommandOrControl+Q",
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
        }).pipe(
          Effect.andThen(app.isPackaged ? launchRecorder : Effect.void),
          Effect.catchCause((cause) =>
            Effect.logError("[application] menu setup failed.", cause)
          )
        )
      );
    };

    const secondInstance = (_event: Electron.Event, argv: Array<string>) => {
      run(
        Effect.sync(() => {
          if (isApplicationQuitRequested(argv)) {
            app.quit();

            return;
          }

          app.emit("activate");
        })
      );
    };

    yield* Effect.acquireRelease(
      Effect.sync(() => {
        app.on("ready", ready);
        app.on("second-instance", secondInstance);
      }),
      () =>
        Effect.sync(() => {
          app.removeListener("ready", ready);
          app.removeListener("second-instance", secondInstance);
        })
    );

    yield* applicationLifecycle.pipe(Effect.provide(ApplicationLayer));
  },
  Effect.scoped
);
