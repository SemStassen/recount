import nodePath from "node:path";

import { Effect } from "effect";
import { app, Menu } from "electron";

import { DesktopLayer } from "./composition.ts";
import { dashboardLifecycle } from "./lifecycle.ts";

export const startDashboard = () => {
  // Profile and singleton ownership must be established before Electron is ready.
  app.setName("Recount Dashboard");
  app.setPath(
    "userData",
    process.env.RECOUNT_DESKTOP_DATA_DIR === undefined
      ? nodePath.join(app.getPath("appData"), "Recount Dashboard")
      : nodePath.join(process.env.RECOUNT_DESKTOP_DATA_DIR, "dashboard-profile")
  );

  const singleton = app.requestSingleInstanceLock();

  if (!singleton || process.argv.includes("--quit-dashboard")) {
    app.exit(0);
  } else {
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
      if (argv.includes("--quit-dashboard")) {
        app.quit();
      } else {
        app.emit("activate");
      }
    });

    Effect.runFork(
      dashboardLifecycle.pipe(
        Effect.scoped,
        Effect.provide(DesktopLayer),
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
  }
};
