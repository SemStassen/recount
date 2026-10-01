import { Effect } from "effect";
import { app, Menu } from "electron";

import { isDesktopQuitRequested } from "../shared/desktop-process.ts";
import { desktopProfileDirectory } from "../shared/paths.ts";
import { DesktopLayer } from "./main/composition.ts";
import { desktopLifecycle } from "./main/lifecycle.ts";

export const startDesktop = () => {
  // Profile and singleton ownership must be established before Electron is ready.
  app.setName("Recount Dashboard");
  app.setPath(
    "userData",
    desktopProfileDirectory(app.getPath("appData"), "desktop")
  );

  const isPrimaryInstance = app.requestSingleInstanceLock();

  if (!isPrimaryInstance || isDesktopQuitRequested(process.argv)) {
    app.exit(0);

    return;
  }

  app.on("ready", () => {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: "Recount",
          submenu: [
            {
              label: "Tracking continues when the dashboard closes",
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
  });

  app.on("second-instance", (_event, argv) => {
    if (isDesktopQuitRequested(argv)) {
      app.quit();

      return;
    }

    app.emit("activate");
  });

  Effect.runFork(
    desktopLifecycle.pipe(
      Effect.provide(DesktopLayer),
      Effect.scoped,
      Effect.catchCause((cause) =>
        Effect.logError("[desktop] application failed.", cause)
      ),
      Effect.ensuring(
        Effect.sync(() => {
          app.exit();
        })
      )
    )
  );
};
