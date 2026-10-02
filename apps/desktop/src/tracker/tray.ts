import type { ScreenObservationStatus } from "@recount/interface/platform";
import type { Context } from "effect";
import { Effect, Layer } from "effect";
import { app, Menu, nativeImage, Tray } from "electron";

import { launchDesktop, quitDesktop } from "../shared/desktop-process.ts";
import { Tracker } from "./tracker.ts";

const createTrayIcon = () => {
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

  return icon;
};

const captureStatusLabel = (status: ScreenObservationStatus) => {
  let label = `Screenpipe ${status.screenpipeState}`;

  if (status.screenpipeState === "running") {
    label = "Screenpipe running";
  }

  if (status.capturePreference === "paused") {
    label = "Screen capture disabled";
  }

  return label;
};

const createTrayMenu = (
  status: ScreenObservationStatus,
  tracker: Context.Service.Shape<typeof Tracker>,
  run: (effect: Effect.Effect<unknown, unknown>) => void
) => {
  const label = captureStatusLabel(status);

  return Menu.buildFromTemplate([
    { label, enabled: false },
    {
      label: "Open Dashboard",
      click: () => {
        launchDesktop();
      },
    },
    {
      label:
        status.capturePreference === "enabled"
          ? "Disable Screen Capture"
          : "Enable Screen Capture",
      click: () => {
        run(
          tracker.setCapturePreference(
            status.capturePreference === "enabled" ? "paused" : "enabled"
          )
        );
      },
    },
    {
      label: "Retry startup",
      enabled: status.screenpipeState === "failed",
      click: () => {
        run(tracker.retryScreenpipeStartup);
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
          tracker.shutdown.pipe(
            Effect.andThen(
              Effect.sync(() => {
                quitDesktop();
                app.quit();
              })
            )
          )
        );
      },
    },
  ]);
};

/** Acquires tray controls for the tracker lifetime. */
export const TrackerTrayLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const tracker = yield* Tracker;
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

    const tray = new Tray(createTrayIcon());
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        tray.destroy();
      })
    );

    const refresh = Effect.gen(function* () {
      const status = yield* tracker.getCaptureStatus;
      const label = captureStatusLabel(status);

      tray.setToolTip(`Recount — ${label}`);
      tray.setContextMenu(createTrayMenu(status, tracker, run));
    });

    yield* refresh.pipe(
      Effect.andThen(Effect.sleep("1 second")),
      Effect.forever,
      Effect.forkScoped
    );
  })
);
