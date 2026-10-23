import type { RecordedActivityStatus } from "@recount/app-ui/host";
import type { Context } from "effect";
import { Effect, FiberSet, Layer, Stream } from "effect";
import { app, Menu, nativeImage, Tray } from "electron";

import { isStartAtLoginEnabled, setStartAtLogin } from "./login-item.ts";
import { MainWindow } from "./main-window.ts";
import { Recorder } from "./recorder/recorder.ts";
import { Updater } from "./updater.ts";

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

const captureStatusLabel = ({
  captureEnabled,
  capture,
}: RecordedActivityStatus) => {
  if (!captureEnabled) {
    return "Screen capture disabled";
  }

  if (capture.phase !== "failed") {
    return `Screen capture ${capture.phase}`;
  }

  return capture.reason === "permissionRequired"
    ? "Screen recording permission required"
    : "Screen capture failed";
};

const createTrayMenu = (
  status: RecordedActivityStatus,
  pendingRelease: string | null,
  recorder: Context.Service.Shape<typeof Recorder>,
  window: Context.Service.Shape<typeof MainWindow>,
  updater: Context.Service.Shape<typeof Updater>,
  run: (effect: Effect.Effect<unknown, unknown>) => void
) => {
  const label = captureStatusLabel(status);

  const menu = Menu.buildFromTemplate([
    { label, enabled: false },
    {
      label: "Open Dashboard",
      click: () => {
        run(window.openOrFocus);
      },
    },
    {
      label: status.captureEnabled
        ? "Disable Screen Capture"
        : "Enable Screen Capture",
      click: () => {
        run(recorder.setCaptureEnabled(!status.captureEnabled));
      },
    },
    {
      label: "Retry startup",
      enabled:
        status.capture.phase === "failed" ||
        status.historyAvailability !== "available",
      click: () => {
        run(recorder.retryCapture);
      },
    },
    ...(process.platform === "darwin" || process.platform === "win32"
      ? [
          {
            id: "start-at-login",
            label: "Start at Login",
            type: "checkbox" as const,
            checked: isStartAtLoginEnabled(),
            enabled: app.isPackaged,
            click: (item: Electron.MenuItem) => {
              setStartAtLogin(item.checked);
            },
          },
        ]
      : []),
    { type: "separator" },
    ...(pendingRelease === null
      ? []
      : [
          {
            label: `Restart to Install ${pendingRelease}`,
            click: () => {
              run(updater.install);
            },
          },
        ]),
    {
      label: "Quit Recount",
      click: () => {
        app.quit();
      },
    },
  ]);

  // The login item can change in System Settings while the menu stays built.
  menu.on("menu-will-show", () => {
    const startAtLogin = menu.getMenuItemById("start-at-login");

    if (startAtLogin) {
      startAtLogin.checked = isStartAtLoginEnabled();
    }
  });

  return menu;
};

/** Menu-bar controls that stay available while the dashboard is closed. */
export const TrayLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const recorder = yield* Recorder;
    const window = yield* MainWindow;
    const updater = yield* Updater;
    const dispatch = yield* FiberSet.makeRuntime();

    const run = <A, E>(effect: Effect.Effect<A, E>) => {
      dispatch(
        effect.pipe(
          Effect.catchCause((cause) =>
            Effect.logError("[desktop] tray operation failed", cause)
          )
        )
      );
    };

    const tray = new Tray(createTrayIcon());
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        tray.destroy();
      })
    );

    yield* Stream.zipLatest(
      recorder.captureStatusChanges,
      updater.pendingReleaseChanges
    ).pipe(
      Stream.runForEach(([status, pendingRelease]) =>
        Effect.sync(() => {
          tray.setToolTip(`Recount — ${captureStatusLabel(status)}`);
          tray.setContextMenu(
            createTrayMenu(
              status,
              pendingRelease,
              recorder,
              window,
              updater,
              run
            )
          );
        })
      ),
      Effect.tapCause((cause) =>
        Effect.logError("[desktop] tray stopped updating", cause)
      ),
      Effect.forkScoped
    );
  })
);
