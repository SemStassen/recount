import type { RecordedActivityStatus } from "@recount/app-ui/host";
import { Effect, FiberSet, Layer, Stream } from "effect";
import { app, Menu, nativeImage, Tray } from "electron";

import { isStartAtLoginEnabled, setStartAtLogin } from "./login-item.ts";
import { MainWindow } from "./main-window.ts";
import { Recorder } from "./recorder/recorder.ts";

// The Logo mark without its tile, in Logo's 32-unit grid. The bowl's right side is a half circle.
const markBlocks = [
  { x: 6, y: 6, width: 6, height: 20, leftRadius: 2, rightRadius: 2 },
  { x: 14, y: 6, width: 10, height: 10, leftRadius: 2, rightRadius: 5 },
  { x: 18, y: 18, width: 8, height: 8, leftRadius: 2, rightRadius: 2 },
];

const isInMark = (x: number, y: number) =>
  markBlocks.some((block) => {
    if (
      x < block.x ||
      x > block.x + block.width ||
      y < block.y ||
      y > block.y + block.height
    ) {
      return false;
    }

    const radius =
      x < block.x + block.width / 2 ? block.leftRadius : block.rightRadius;

    const nearestX = Math.min(
      Math.max(x, block.x + radius),
      block.x + block.width - radius
    );

    const nearestY = Math.min(
      Math.max(y, block.y + radius),
      block.y + block.height - radius
    );

    return (x - nearestX) ** 2 + (y - nearestY) ** 2 <= radius ** 2;
  });

const createTrayIcon = () => {
  // A template icon drawn at 2x for Retina menu bars, without a renderer or asset dependency.
  const size = 32;
  const samplesPerAxis = 4;
  const pixels = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let coveredSamples = 0;

      for (let sampleY = 0; sampleY < samplesPerAxis; sampleY += 1) {
        for (let sampleX = 0; sampleX < samplesPerAxis; sampleX += 1) {
          if (
            isInMark(
              x + (sampleX + 0.5) / samplesPerAxis,
              y + (sampleY + 0.5) / samplesPerAxis
            )
          ) {
            coveredSamples += 1;
          }
        }
      }

      pixels[(y * size + x) * 4 + 3] = Math.round(
        (coveredSamples / samplesPerAxis ** 2) * 255
      );
    }
  }

  const icon = nativeImage.createFromBitmap(pixels, {
    width: size,
    height: size,
    scaleFactor: 2,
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

/** Menu-bar controls that stay available while the dashboard is closed. */
export const trayLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    const recorder = yield* Recorder;
    const window = yield* MainWindow;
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

    const createTrayMenu = (status: RecordedActivityStatus) => {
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

    const tray = new Tray(createTrayIcon());
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        tray.destroy();
      })
    );

    yield* recorder.captureStatusChanges.pipe(
      Stream.runForEach((status) =>
        Effect.sync(() => {
          tray.setToolTip(`Recount — ${captureStatusLabel(status)}`);
          tray.setContextMenu(createTrayMenu(status));
        })
      ),
      Effect.tapCause((cause) =>
        Effect.logError("[desktop] tray stopped updating", cause)
      ),
      Effect.forkScoped
    );
  })
);
