import { spawn } from "node:child_process";

import { Effect, Layer } from "effect";
import { app, Menu, nativeImage, Tray } from "electron";

import { TrackerCoordinator } from "./coordinator.ts";

/** Launch another process from the same desktop package. */
const launchDashboard = (quit = false) => {
  const args = quit ? ["--quit-dashboard"] : [];

  if (!app.isPackaged) {
    args.unshift(app.getAppPath());
  }

  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: "ignore",
  });

  child.on("error", (error) => {
    console.error("Could not launch dashboard", error);
  });
  child.unref();
};

/** Acquires tray controls for the tracker lifetime. */
export const TrackerTrayLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const coordinator = yield* TrackerCoordinator;
    const scope = yield* Effect.scope;

    const run = (effect: Effect.Effect<unknown, unknown>) => {
      Effect.runFork(
        effect.pipe(
          Effect.catchCause((cause) =>
            Effect.logError("[tracker] operation failed", cause)
          ),
          Effect.forkIn(scope)
        )
      );
    };

    // A template icon with a transparent margin, without a renderer or asset dependency.
    const pixels = Buffer.alloc(16 * 16 * 4);

    for (let y = 3; y < 13; y += 1) {
      for (let x = 3; x < 13; x += 1) {
        if ((x - 7.5) ** 2 + (y - 7.5) ** 2 <= 25) {
          pixels[(y * 16 + x) * 4 + 3] = 255;
        }
      }
    }

    const icon = nativeImage.createFromBitmap(pixels, {
      width: 16,
      height: 16,
    });

    icon.setTemplateImage(true);
    const tray = new Tray(icon);
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        tray.destroy();
      })
    );

    const refresh = Effect.gen(function* () {
      const status = yield* coordinator.getStatus;
      let label = `Tracker ${status.collector}`;

      if (status.collector === "running") {
        label = "Tracking";
      }

      if (status.capturePreference === "paused") {
        label = "Tracking paused";
      }

      if (status.authorization === "signedOut") {
        label = "Signed out";
      }

      tray.setToolTip(`Recount — ${label}`);
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label, enabled: false },
          {
            label: "Open Dashboard",
            click: () => {
              launchDashboard();
            },
          },
          {
            label:
              status.capturePreference === "enabled"
                ? "Pause Tracking"
                : "Resume Tracking",
            click: () => {
              run(
                coordinator.setCapturePreference(
                  status.capturePreference === "enabled" ? "paused" : "enabled"
                )
              );
            },
          },
          {
            label: "Retry Capture",
            enabled: status.collector === "failed",
            click: () => {
              run(coordinator.retryCollector);
            },
          },
          ...(process.platform === "darwin" || process.platform === "win32"
            ? [
                {
                  label: "Start at Login",
                  type: "checkbox" as const,
                  checked: app.getLoginItemSettings({ args: ["--tracker"] })
                    .openAtLogin,
                  enabled: app.isPackaged,
                  click: (item: Electron.MenuItem) => {
                    app.setLoginItemSettings({
                      openAtLogin: item.checked,
                      args: ["--tracker"],
                    });
                  },
                },
              ]
            : []),
          { type: "separator" },
          {
            label: "Quit Recount Completely",
            click: () => {
              run(
                coordinator.shutdown.pipe(
                  Effect.andThen(
                    Effect.sync(() => {
                      launchDashboard(true);
                      app.quit();
                    })
                  )
                )
              );
            },
          },
        ])
      );
    });

    yield* refresh.pipe(
      Effect.andThen(Effect.sleep("1 second")),
      Effect.forever,
      Effect.forkScoped
    );
  })
);
