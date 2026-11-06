import { canRetryCapture, CaptureStatus } from "@recount/app-ui/host";
import type { RecordedActivityStatus } from "@recount/app-ui/host";
import { Effect, FiberSet, Layer, Stream } from "effect";
import { app, Menu, nativeImage, Tray } from "electron";

import { isStartAtLoginEnabled, setStartAtLogin } from "./login-item.ts";
import { MainWindow } from "./main-window.ts";
import { Recorder } from "./recorder/recorder.ts";
import trayIconDataUrl from "./tray-icon.png?inline";

const makeTrayIcon = () => {
  // The Logo mark without its tile, drawn at 32 px for 16 pt Retina menu bars.
  const icon = nativeImage.createEmpty();

  icon.addRepresentation({ scaleFactor: 2, dataURL: trayIconDataUrl });
  icon.setTemplateImage(true);

  return icon;
};

const captureStatusLabel = ({
  isCaptureEnabled,
  capture,
}: RecordedActivityStatus) => {
  if (!isCaptureEnabled) {
    return "Screen capture disabled";
  }

  return CaptureStatus.match(capture, {
    Stopped: () => "Screen capture stopped",
    Starting: () => "Screen capture starting",
    Ready: () => "Screen capture ready",
    Failed: ({ reason }) =>
      ({
        permissionRequired: "Screen recording permission required",
        unavailable: "Screen capture failed",
      })[reason],
  });
};

/** Menu-bar controls that stay available while the dashboard is closed. */
export const trayLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const recorder = yield* Recorder;
    const mainWindow = yield* MainWindow;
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

    const makeTrayMenu = (status: RecordedActivityStatus) => {
      const label = captureStatusLabel(status);

      const menu = Menu.buildFromTemplate([
        { label, enabled: false },
        {
          label: "Open Dashboard",
          click: () => {
            run(mainWindow.openOrFocus);
          },
        },
        {
          label: status.isCaptureEnabled
            ? "Disable Screen Capture"
            : "Enable Screen Capture",
          click: () => {
            run(recorder.setCaptureEnabled(!status.isCaptureEnabled));
          },
        },
        {
          label: "Retry startup",
          enabled: canRetryCapture(status),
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

    const tray = new Tray(makeTrayIcon());
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        tray.destroy();
      })
    );

    yield* recorder.captureStatusChanges.pipe(
      Stream.runForEach((status) =>
        Effect.sync(() => {
          tray.setToolTip(`Recount — ${captureStatusLabel(status)}`);
          tray.setContextMenu(makeTrayMenu(status));
        })
      ),
      Effect.tapCause((cause) =>
        Effect.logError("[desktop] tray stopped updating", cause)
      ),
      Effect.forkScoped
    );
  })
);
